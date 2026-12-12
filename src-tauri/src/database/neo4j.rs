use super::{
    integer_value, AppError, AppState, ConnectRequest, ConnectResponse, DatabaseInfo, GraphData,
    GraphEdge, GraphNode, ItemCount, SchemaStats,
};
use neo4rs::{query, BoltMap, BoltNode, BoltPath, BoltType, ConfigBuilder, Graph, Row};
use serde::{de::IntoDeserializer, Deserialize};
use serde_json::{json, Map, Value};
use std::collections::HashSet;

mod projection;

// 连接池与当前数据库必须一起切换，其他引擎的连接不能改写这个数据库名。
#[derive(Clone)]
pub(super) struct Session {
    graph: Graph,
    database: String,
}

fn disconnected() -> AppError {
    AppError::ConnectionError("Neo4j 连接已断开，请重新连接".into())
}

fn query_error(e: impl std::fmt::Display) -> AppError {
    AppError::QueryError(e.to_string())
}

async fn verify(graph: &Graph, database: &str) -> Result<(), AppError> {
    if database.is_empty() || database.eq_ignore_ascii_case("system") {
        return Err(AppError::InvalidOperation("请选择业务数据库".into()));
    }
    graph
        .run_on(database, query("RETURN 1 AS ping"))
        .await
        .map_err(|e| AppError::ConnectionError(format!("连接数据库 {database} 失败: {e}")))
}

pub async fn connect(state: &AppState, req: &ConnectRequest) -> Result<ConnectResponse, AppError> {
    let uri = req.uri.as_deref().unwrap_or("").trim();
    let user = req.user.as_deref().unwrap_or("neo4j").trim();
    let password = req.password.as_deref().unwrap_or("");
    let database = req.database.as_deref().unwrap_or("neo4j").trim();

    if uri.is_empty() {
        return Err(AppError::ConnectionError("连接 URI 不能为空".into()));
    }
    if password.is_empty() {
        return Err(AppError::ConnectionError("密码不能为空".into()));
    }

    let config = ConfigBuilder::default()
        .uri(uri)
        .user(user)
        .password(password)
        .db(database)
        .build()
        .map_err(|e| AppError::SystemError(format!("配置错误: {e}")))?;
    let graph = Graph::connect(config)
        .map_err(|e| AppError::ConnectionError(format!("Neo4j 连接失败: {e}")))?;

    verify(&graph, database).await?;
    *state.neo4j_graph.lock().await = Some(Session {
        graph,
        database: database.to_owned(),
    });

    Ok(ConnectResponse {
        message: format!("已成功连接到 Neo4j ({database}@{uri})"),
        read_only: false,
        auto_created: false,
    })
}

pub async fn execute(state: &AppState, cypher: &str) -> Result<GraphData, AppError> {
    let guard = state.neo4j_graph.lock().await;
    let session = guard.as_ref().ok_or_else(disconnected)?;
    // 单条语句由 Bolt 自动提交。必须完整消费结果流，以捕获 PULL 阶段的运行时错误。
    let mut stream = session
        .graph
        .execute_on(session.database.as_str(), query(cypher))
        .await
        .map_err(query_error)?;
    let mut result = QueryResult::new(cypher);
    while let Some(row) = stream.next().await.map_err(query_error)? {
        result.push_row(&row)?;
    }
    Ok(result.data)
}

pub async fn list_databases(state: &AppState) -> Result<Vec<DatabaseInfo>, AppError> {
    let guard = state.neo4j_graph.lock().await;
    let session = guard.as_ref().ok_or_else(disconnected)?;
    let mut stream = session
        .graph
        .execute_on("system", query("SHOW DATABASES"))
        .await
        .map_err(query_error)?;
    let mut databases = Vec::new();
    while let Some(row) = stream.next().await.map_err(query_error)? {
        let name: String = row.get("name").map_err(query_error)?;
        if name != "system" {
            databases.push(DatabaseInfo {
                name,
                is_default: row.get("default").map_err(query_error)?,
                status: row.get("currentStatus").map_err(query_error)?,
            });
        }
    }
    if databases.is_empty() {
        databases.push(DatabaseInfo {
            name: session.database.clone(),
            is_default: true,
            status: "online".into(),
        });
    }
    Ok(databases)
}

pub async fn switch_database(state: &AppState, db_name: &str) -> Result<String, AppError> {
    let mut guard = state.neo4j_graph.lock().await;
    let session = guard.as_mut().ok_or_else(disconnected)?;
    let db_name = db_name.trim();
    verify(&session.graph, db_name).await?;
    session.database = db_name.to_owned();
    Ok(format!("已切换到数据库: {db_name}"))
}

impl Session {
    async fn counts(&self, cypher: &str) -> Result<Vec<ItemCount>, AppError> {
        let mut stream = self
            .graph
            .execute_on(self.database.as_str(), query(cypher))
            .await
            .map_err(query_error)?;
        let mut items = Vec::new();
        while let Some(row) = stream.next().await.map_err(query_error)? {
            items.push(ItemCount {
                name: row.get("name").map_err(query_error)?,
                count: row.get("c").map_err(query_error)?,
            });
        }
        Ok(items)
    }
}

pub async fn get_schema_stats(state: &AppState) -> Result<SchemaStats, AppError> {
    // 概览可能需要扫描全库，只取连接和库名的快照，首屏预览无需等待统计结束。
    let session = state
        .neo4j_graph
        .lock()
        .await
        .clone()
        .ok_or_else(disconnected)?;
    // 节点可能有多个标签或没有标签，不能将标签数简单累加。
    let mut stream = session
        .graph
        .execute_on(
            session.database.as_str(),
            query("MATCH (n) RETURN count(n) AS c"),
        )
        .await
        .map_err(query_error)?;
    let total_nodes = stream
        .next()
        .await
        .map_err(query_error)?
        .ok_or_else(|| query_error("查询节点总数未返回结果"))?
        .get("c")
        .map_err(query_error)?;
    drop(stream);
    let labels = session
        .counts(
            "MATCH (n) UNWIND labels(n) AS name RETURN name, count(*) AS c ORDER BY c DESC, name",
        )
        .await?;
    let rel_types = session
        .counts("MATCH ()-[r]->() RETURN type(r) AS name, count(*) AS c ORDER BY c DESC, name")
        .await?;
    Ok(SchemaStats {
        total_nodes,
        total_edges: rel_types.iter().map(|item| item.count).sum(),
        labels,
        rel_types,
    })
}

#[derive(Default)]
struct QueryResult {
    data: GraphData,
    node_ids: HashSet<String>,
    edge_ids: HashSet<String>,
}

impl QueryResult {
    fn new(cypher: &str) -> Self {
        Self {
            data: GraphData {
                columns: projection::columns(cypher).unwrap_or_default(),
                ..GraphData::default()
            },
            ..Self::default()
        }
    }

    fn push_row(&mut self, row: &Row) -> Result<(), AppError> {
        if self.data.rows.is_empty() {
            // 通配符、隐式列或无法确认的表达式统一回退到真实列名排序。
            let actual: HashSet<_> = row.keys().into_iter().map(|k| k.value.as_str()).collect();
            if self.data.columns.len() != actual.len()
                || self
                    .data
                    .columns
                    .iter()
                    .any(|k| !actual.contains(k.as_str()))
            {
                self.data.columns = actual.into_iter().map(str::to_owned).collect();
                self.data.columns.sort_unstable();
            }
        }
        let mut cells = Vec::with_capacity(self.data.columns.len());
        for i in 0..self.data.columns.len() {
            let value = row
                .get::<BoltType>(&self.data.columns[i])
                .map_err(query_error)?;
            cells.push(self.value(&value)?);
        }
        self.data.rows.push(cells);
        Ok(())
    }

    fn node(&mut self, node: &BoltNode) -> Result<GraphNode, AppError> {
        let mut props = self.properties(&node.properties)?;
        let labels = node
            .labels
            .value
            .iter()
            .filter_map(|item| match item {
                BoltType::String(s) => Some(s.value.as_str()),
                _ => None,
            })
            .collect::<Vec<_>>();
        props.insert("_labels".to_owned(), json!(labels));
        let node = GraphNode {
            id: node.id.value.to_string(),
            properties: Value::Object(props),
        };
        if self.node_ids.insert(node.id.clone()) {
            self.data.nodes.push(node.clone());
        }
        Ok(node)
    }

    fn edge(
        &mut self,
        id: i64,
        source: String,
        target: String,
        label: &str,
        properties: &BoltMap,
    ) -> Result<GraphEdge, AppError> {
        let edge = GraphEdge {
            id: id.to_string(),
            source,
            target,
            label: label.to_owned(),
            properties: Value::Object(self.properties(properties)?),
        };
        if self.edge_ids.insert(edge.id.clone()) {
            self.data.edges.push(edge.clone());
        }
        Ok(edge)
    }

    fn path(&mut self, path: &BoltPath) -> Result<Value, AppError> {
        let invalid = || query_error("Neo4j 路径索引无效");
        let nodes = path
            .nodes()
            .iter()
            .map(|node| self.node(node))
            .collect::<Result<Vec<_>, _>>()?;
        let rels = path.rels();
        let indices = path.indices();
        let (pairs, remainder) = indices.as_chunks::<2>();
        if !remainder.is_empty() {
            return Err(invalid());
        }
        let mut current = nodes.first().ok_or_else(invalid)?;
        let mut visits = vec![current];
        let mut edges = Vec::new();
        // Bolt 路径格式为去重的节点、关系及 (带符号的关系序号, 下一节点下标) 序列。
        // 关系序号从 1 开始，负号表示逆着箭头遍历。下一节点可能曾经访问过。
        for pair in pairs {
            let rel_index = pair[0]
                .value
                .unsigned_abs()
                .checked_sub(1)
                .ok_or_else(invalid)?;
            let rel = rels.get(rel_index as usize).ok_or_else(invalid)?;
            let next = nodes.get(pair[1].value as usize).ok_or_else(invalid)?;
            let (source, target) = if pair[0].value > 0 {
                (current, next)
            } else {
                (next, current)
            };
            edges.push(self.edge(
                rel.id.value,
                source.id.clone(),
                target.id.clone(),
                &rel.typ.value,
                &rel.properties,
            )?);
            current = next;
            visits.push(next);
        }
        Ok(json!({"nodes": visits, "edges": edges}))
    }

    fn properties(&mut self, map: &BoltMap) -> Result<Map<String, Value>, AppError> {
        map.value
            .iter()
            .map(|(k, v)| Ok((k.value.clone(), self.value(v)?)))
            .collect()
    }

    fn value(&mut self, value: &BoltType) -> Result<Value, AppError> {
        Ok(match value {
            BoltType::Null(_) => Value::Null,
            BoltType::Boolean(b) => json!(b.value),
            BoltType::Integer(i) => integer_value(i.value),
            BoltType::Float(f) => json!(f.value),
            BoltType::String(s) => Value::String(s.value.clone()),
            BoltType::List(list) => Value::Array(
                list.value
                    .iter()
                    .map(|v| self.value(v))
                    .collect::<Result<_, _>>()?,
            ),
            BoltType::Map(map) => Value::Object(self.properties(map)?),
            BoltType::Bytes(b) => json!(b.value.as_ref()),
            BoltType::Node(node) => json!(self.node(node)?),
            BoltType::Relation(rel) => json!(self.edge(
                rel.id.value,
                rel.start_node_id.value.to_string(),
                rel.end_node_id.value.to_string(),
                &rel.typ.value,
                &rel.properties
            )?),
            BoltType::Path(path) => self.path(path)?,
            other => Value::String(
                String::deserialize(other.into_deserializer())
                    .unwrap_or_else(|_| format!("{other:?}")),
            ),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use neo4rs::{BoltList, BoltUnboundedRelation};

    fn cyclic_path() -> BoltPath {
        let nodes = [0, 1]
            .into_iter()
            .map(|id| {
                BoltType::Node(BoltNode::new(
                    id.into(),
                    vec!["Person".into()].into(),
                    BoltMap::default(),
                ))
            })
            .collect::<Vec<_>>()
            .into();
        let rels = [0, 1]
            .into_iter()
            .map(|id| {
                BoltType::UnboundedRelation(BoltUnboundedRelation::new(
                    id.into(),
                    "KNOWS".into(),
                    BoltMap::default(),
                ))
            })
            .collect::<Vec<_>>()
            .into();
        BoltPath {
            nodes,
            rels,
            indices: vec![(-1).into(), 1.into(), 2.into(), 0.into()].into(),
        }
    }

    #[test]
    fn reverse_paths_revisits_and_parallel_edges() {
        let mut result = QueryResult::default();
        let path = result.path(&cyclic_path()).unwrap();
        assert_eq!(result.data.nodes.len(), 2);
        assert_eq!(result.data.edges.len(), 2);
        assert!(result
            .data
            .edges
            .iter()
            .all(|e| e.source == "1" && e.target == "0"));
        assert_eq!(path["nodes"][0], path["nodes"][2]);
        assert_eq!(path["nodes"][1]["id"], "1");
    }

    #[test]
    fn invalid_path_indices_return_an_error() {
        let mut result = QueryResult::default();
        let mut path = cyclic_path();
        for indices in [vec![1], vec![0, 1], vec![3, 0], vec![1, -1]] {
            path.indices =
                BoltList::from(indices.into_iter().map(BoltType::from).collect::<Vec<_>>());
            assert!(result.path(&path).is_err());
        }
    }

    #[test]
    fn column_order_does_not_depend_on_map_order() {
        let mut result = QueryResult::default();
        for (names, values) in [(["数量", "n.code"], [1, 2]), (["n.code", "数量"], [3, 4])] {
            let row = Row::new(
                vec![names[0].into(), names[1].into()].into(),
                vec![values[0].into(), values[1].into()].into(),
            );
            result.push_row(&row).unwrap();
        }
        assert_eq!(result.data.columns, ["n.code", "数量"]);
        assert_eq!(
            result.data.rows,
            [vec![json!(2), json!(1)], vec![json!(3), json!(4)]]
        );
        assert!(result.data.nodes.is_empty());
    }

    #[test]
    fn paths_nested_in_collections_keep_rows_and_deduplicate_the_graph() {
        let mut result = QueryResult::default();
        let row = Row::new(
            vec!["items".into()].into(),
            vec![BoltType::List(vec![BoltType::Path(cyclic_path())].into())].into(),
        );
        result.push_row(&row).unwrap();
        result.push_row(&row).unwrap();
        assert_eq!(result.data.nodes.len(), 2);
        assert_eq!(result.data.edges.len(), 2);
        assert_eq!(result.data.rows.len(), 2);
        assert_eq!(result.data.rows[1][0][0]["edges"][0]["source"], "1");
    }
}
