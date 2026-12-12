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
use std::sync::mpsc;
use tokio::sync::{oneshot, Mutex};

type Job = Box<dyn FnOnce(&Connection<'_>) + Send>;

// Connection 借用 Database。让一个专用线程持有二者，避免自引用和 unsafe，
// 并保留跨语句的图投影、事务与连接设置。每个已连接的本地库只有一个线程。
pub(super) struct Session {
    jobs: mpsc::Sender<Job>,
    stopped: oneshot::Receiver<()>,
}

impl Session {
    async fn close(self) -> Result<(), AppError> {
        drop(self.jobs);
        // 释放 C++ 的文件锁之后才允许调用方立即以只读等模式重新打开。
        self.stopped.await.map_err(|_| worker_error())
    }
}

fn slot(state: &AppState) -> &Mutex<Option<Session>> {
    #[cfg(feature = "lbug")]
    {
        &state.lbug_db
    }
    #[cfg(feature = "kuzu")]
    {
        &state.kuzu_db
    }
}

fn worker_error() -> AppError {
    AppError::ConnectionError("本地数据库工作线程已退出，请重新连接".into())
}

fn open(
    engine: &str,
    path: &str,
    read_only: bool,
) -> Result<(Database, ConnectResponse), AppError> {
    if path.is_empty() {
        return Err(AppError::ConnectionError(format!(
            "{engine} 数据库路径不能为空"
        )));
    }
    let db_path = Path::new(path);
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

    let database = Database::new(path, SystemConfig::default().read_only(read_only))
        .map_err(|e| AppError::ConnectionError(format!("{engine} 初始化失败: {e}")))?;
    let action = if auto_created {
        "已创建并连接到"
    } else if read_only {
        "已以只读模式连接到"
    } else {
        "已连接到"
    };
    Ok((
        database,
        ConnectResponse {
            message: format!("{action} {engine}: {path}"),
            read_only,
            auto_created,
        },
    ))
}

fn verified_connection(database: &Database) -> Result<Connection<'_>, AppError> {
    let conn = Connection::new(database)
        .map_err(|e| AppError::ConnectionError(format!("初始化连接失败: {e}")))?;
    // 对刚创建且尚未建表的空库，MATCH (n) 不能作为可靠的探活语句。
    conn.query("RETURN 1")
        .map_err(|e| AppError::ConnectionError(format!("连接验证失败: {e}")))?;
    Ok(conn)
}

pub(super) async fn connect(
    state: &AppState,
    engine: &'static str,
    path: Option<&str>,
    read_only: bool,
) -> Result<ConnectResponse, AppError> {
    let path = path.unwrap_or_default().trim().to_owned();
    let mut guard = slot(state).lock().await;
    let (jobs, queue) = mpsc::channel::<Job>();
    let (ready, started) = oneshot::channel();
    let (done, stopped) = oneshot::channel();
    std::thread::Builder::new()
        .name(format!("atlas-{engine}"))
        .spawn(move || {
            let (database, response) = match open(engine, &path, read_only) {
                Ok(opened) => opened,
                Err(error) => {
                    let _ = ready.send(Err(error));
                    return;
                }
            };
            let connection = match verified_connection(&database) {
                Ok(conn) => conn,
                Err(error) => {
                    let _ = ready.send(Err(error));
                    return;
                }
            };
            if ready.send(Ok(response)).is_ok() {
                for job in queue {
                    job(&connection);
                }
            }
            drop(connection);
            drop(database);
            let _ = done.send(());
        })
        .map_err(|e| AppError::SystemError(format!("创建数据库工作线程失败: {e}")))?;
    let response = started.await.map_err(|_| worker_error())??;
    // 新连接验证失败时，原有会话仍然可用。
    if let Some(old) = guard.take() {
        // 旧线程异常退出后仍允许重新连接。当前线程已经完成探活。
        let _ = old.close().await;
    }
    *guard = Some(Session { jobs, stopped });
    Ok(response)
}

pub(super) async fn disconnect(state: &AppState) -> Result<(), AppError> {
    let mut guard = slot(state).lock().await;
    if let Some(session) = guard.take() {
        session.close().await?;
    }
    Ok(())
}

fn query_error(e: impl std::fmt::Display) -> AppError {
    AppError::QueryError(e.to_string())
}

async fn with_connection<T: Send + 'static>(
    state: &AppState,
    f: impl FnOnce(&Connection<'_>) -> Result<T, AppError> + Send + 'static,
) -> Result<T, AppError> {
    let guard = slot(state).lock().await;
    let session = guard
        .as_ref()
        .ok_or_else(|| AppError::ConnectionError("本地库已断开".into()))?;
    let (reply, result) = oneshot::channel();
    session
        .jobs
        .send(Box::new(move |conn| {
            let _ = reply.send(f(conn));
        }))
        .map_err(|_| worker_error())?;
    result.await.map_err(|_| worker_error())?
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
