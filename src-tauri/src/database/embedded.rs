//! Ladybug 与 Kuzu 使用相同的值模型与查询接口。两项 feature 不能同时开启。
use super::{
    integer_value, AppError, AppState, ConnectResponse, GraphData, GraphEdge, GraphNode, ItemCount,
    SchemaStats,
};
use engine::{Connection, Database, NodeVal, RelVal, SystemConfig, Value as Cell};
#[cfg(feature = "kuzu")]
use kuzu as engine;
#[cfg(feature = "lbug")]
use lbug as engine;
use serde_json::{json, Map, Value};
use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;
use tokio::sync::Mutex;

type DatabaseSlot = Arc<Mutex<Option<Database>>>;

fn slot(state: &AppState) -> DatabaseSlot {
    #[cfg(feature = "lbug")]
    {
        state.lbug_db.clone()
    }
    #[cfg(feature = "kuzu")]
    {
        state.kuzu_db.clone()
    }
}

// C++ 驱动提供的是阻塞接口，在工作线程中打开数据库、执行查询，避免占用异步运行时。
async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, AppError> + Send + 'static,
) -> Result<T, AppError> {
    tokio::task::spawn_blocking(f)
        .await
        .map_err(|e| AppError::SystemError(format!("数据库工作线程异常: {e}")))?
}

pub(super) async fn connect(
    state: &AppState,
    engine: &'static str,
    path: Option<&str>,
    read_only: bool,
) -> Result<ConnectResponse, AppError> {
    let path = path.unwrap_or_default().trim().to_string();
    let db = slot(state);
    blocking(move || {
        if path.is_empty() {
            return Err(AppError::ConnectionError(format!(
                "{engine} 数据库路径不能为空"
            )));
        }
        let db_path = Path::new(&path);
        let auto_created = !db_path
            .try_exists()
            .map_err(|e| AppError::ConnectionError(e.to_string()))?;
        if auto_created && read_only {
            return Err(AppError::ConnectionError(
                "只读路径不存在，请先用读写模式创建数据库".into(),
            ));
        }
        if auto_created {
            if let Some(parent) = db_path.parent().filter(|p| !p.as_os_str().is_empty()) {
                std::fs::create_dir_all(parent)
                    .map_err(|e| AppError::SystemError(format!("创建数据库目录失败: {e}")))?;
            }
        }

        let mut guard = db.blocking_lock();
        let database = Database::new(&path, SystemConfig::default().read_only(read_only))
            .map_err(|e| AppError::ConnectionError(format!("{engine} 初始化失败: {e}")))?;
        // 对刚创建且尚未建表的空库，MATCH (n) 不能作为可靠的探活语句。
        Connection::new(&database)
            .and_then(|conn| conn.query("RETURN 1").map(|_| ()))
            .map_err(|e| AppError::ConnectionError(format!("连接验证失败: {e}")))?;
        *guard = Some(database);
        let action = if auto_created {
            "已创建并连接到"
        } else if read_only {
            "已以只读模式连接到"
        } else {
            "已连接到"
        };
        Ok(ConnectResponse {
            message: format!("{action} {engine}: {path}"),
            read_only,
            auto_created,
        })
    })
    .await
}

fn query_error(e: impl std::fmt::Display) -> AppError {
    AppError::QueryError(e.to_string())
}

async fn with_connection<T: Send + 'static>(
    state: &AppState,
    f: impl FnOnce(&Connection<'_>) -> Result<T, AppError> + Send + 'static,
) -> Result<T, AppError> {
    let db = slot(state);
    blocking(move || {
        let guard = db.blocking_lock();
        let database = guard
            .as_ref()
            .ok_or_else(|| AppError::ConnectionError("本地库已断开".into()))?;
        let conn = Connection::new(database)
            .map_err(|e| AppError::ConnectionError(format!("初始化连接失败: {e}")))?;
        f(&conn)
    })
    .await
}

pub async fn execute(state: &AppState, cypher: &str) -> Result<GraphData, AppError> {
    let cypher = cypher.to_owned();
    with_connection(state, move |conn| {
        let result = conn.query(&cypher).map_err(query_error)?;
        let mut data = GraphData {
            columns: result.get_column_names(),
            ..GraphData::default()
        };
        let id_col = data.columns.iter().position(|col| col == "atlas_rel_id");
        let mut graph = Entities::default();
        for row in result {
            // RelVal 不含关系自身的内部 ID。只有单条直接返回的关系才能关联该列。
            let rel_id = match id_col.and_then(|index| row.get(index)) {
                Some(Cell::InternalID(id))
                    if id.offset < (1 << 62)
                        && row.iter().filter(|v| matches!(v, Cell::Rel(_))).count() == 1 =>
                {
                    Some(id.to_string())
                }
                _ => None, // CREATE 同一条语句返回的临时 offset 从 2^62 开始，不能用于后续写入。
            };
            data.rows.push(
                row.iter()
                    .map(|cell| graph.value(cell, rel_id.as_deref()))
                    .collect(),
            );
        }
        data.nodes = graph.nodes;
        data.edges = graph.edges;
        Ok(data)
    })
    .await
}

pub async fn get_schema_stats(state: &AppState) -> Result<SchemaStats, AppError> {
    with_connection(state, |conn| {
        let mut stats = SchemaStats {
            total_nodes: 0,
            total_edges: 0,
            labels: vec![],
            rel_types: vec![],
        };
        for row in conn
            .query("CALL show_tables() RETURN name, type")
            .map_err(query_error)?
        {
            let [Cell::String(name), Cell::String(kind)] = row.as_slice() else {
                return Err(query_error("无法解析本地库表信息"));
            };
            let quoted = name.replace('`', "``");
            let pattern = match kind.as_str() {
                "NODE" => format!("(n:`{quoted}`)"),
                "REL" => format!("()-[r:`{quoted}`]->()"),
                _ => continue,
            };
            let mut counts = conn
                .query(&format!("MATCH {pattern} RETURN count(*)"))
                .map_err(query_error)?;
            let Some(Cell::Int64(count)) = counts.next().and_then(|row| row.into_iter().next())
            else {
                return Err(query_error(format!("无法读取 {name} 数量")));
            };
            let entry = ItemCount {
                name: name.clone(),
                count,
            };
            if kind == "NODE" {
                stats.total_nodes += count;
                stats.labels.push(entry);
            } else {
                stats.total_edges += count;
                stats.rel_types.push(entry);
            }
        }
        Ok(stats)
    })
    .await
}

#[derive(Default)]
struct Entities {
    nodes: Vec<GraphNode>,
    edges: Vec<GraphEdge>,
    node_ids: HashSet<String>,
    edge_ids: HashSet<String>,
}

impl Entities {
    fn properties(&mut self, pairs: &[(String, Cell)]) -> Map<String, Value> {
        pairs
            .iter()
            .map(|(k, v)| (k.clone(), self.value(v, None)))
            .collect()
    }

    fn node(&mut self, value: &NodeVal) -> GraphNode {
        let mut properties = self.properties(value.get_properties());
        properties.insert("_labels".into(), json!([value.get_label_name()]));
        let node = GraphNode {
            id: value.get_node_id().to_string(),
            properties: Value::Object(properties),
        };
        if self.node_ids.insert(node.id.clone()) {
            self.nodes.push(node.clone());
        }
        node
    }

    fn edge(&mut self, value: &RelVal, rel_id: Option<&str>) -> GraphEdge {
        let source = value.get_src_node().to_string();
        let target = value.get_dst_node().to_string();
        let label = value.get_label_name().clone();
        let id = rel_id
            .map(str::to_string)
            .unwrap_or_else(|| format!("{source}-{label}->{target}"));
        let edge = GraphEdge {
            id,
            source,
            target,
            label,
            properties: Value::Object(self.properties(value.get_properties())),
        };
        if self.edge_ids.insert(edge.id.clone()) {
            self.edges.push(edge.clone());
        }
        edge
    }

    fn value(&mut self, value: &Cell, rel_id: Option<&str>) -> Value {
        match value {
            Cell::Node(n) => json!(self.node(n)),
            Cell::Rel(r) => json!(self.edge(r, rel_id)),
            Cell::RecursiveRel { nodes, rels } => json!({
                "nodes": nodes.iter().map(|n| self.node(n)).collect::<Vec<_>>(),
                "edges": rels.iter().map(|r| self.edge(r, None)).collect::<Vec<_>>(),
            }),
            Cell::List(_, items) | Cell::Array(_, items) => {
                Value::Array(items.iter().map(|item| self.value(item, None)).collect())
            }
            Cell::Struct(fields) => Value::Object(self.properties(fields)),
            Cell::Map(_, pairs) => Value::Array(
                pairs
                    .iter()
                    .map(|(k, v)| json!([self.value(k, None), self.value(v, None)]))
                    .collect(),
            ),
            Cell::Union { value, .. } => self.value(value, None),
            Cell::Null(_) => Value::Null,
            Cell::Bool(b) => json!(b),
            Cell::Int128(i) => integer_value(*i),
            Cell::Int64(i) => integer_value(*i),
            Cell::Int32(i) => json!(i),
            Cell::Int16(i) => json!(i),
            Cell::Int8(i) => json!(i),
            Cell::UInt64(i) => integer_value(*i),
            Cell::UInt32(i) => json!(i),
            Cell::UInt16(i) => json!(i),
            Cell::UInt8(i) => json!(i),
            Cell::Double(d) => json!(d),
            Cell::Float(f) => json!(f),
            Cell::String(s) => Value::String(s.clone()),
            Cell::Blob(bytes) => json!(bytes),
            _ => Value::String(value.to_string()),
        }
    }
}
