#![cfg(any(feature = "lbug", feature = "kuzu"))]

use serde_json::json;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri_app_lib::database::{
    connect, disconnect, execute, get_schema_stats, AppState, ConnectRequest,
};

#[cfg(feature = "lbug")]
const ENGINE: &str = "lbug";
#[cfg(feature = "kuzu")]
const ENGINE: &str = "kuzu";

struct TestDir(PathBuf);

impl TestDir {
    fn new() -> Self {
        let token = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        Self(std::env::temp_dir().join(format!("atlasgraph-{ENGINE}-{token}")))
    }

    fn request(&self, read_only: bool) -> ConnectRequest {
        let path = self
            .0
            .join(format!("graph.{ENGINE}"))
            .to_string_lossy()
            .into_owned();
        ConnectRequest {
            is_neo4j: false,
            db_type: Some(ENGINE.to_owned()),
            uri: None,
            user: None,
            password: None,
            lbug_path: (ENGINE == "lbug").then(|| path.clone()),
            kuzu_path: (ENGINE == "kuzu").then_some(path),
            database: None,
            read_only: Some(read_only),
        }
    }
}

impl Drop for TestDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[tokio::test]
async fn missing_read_only_database_creates_no_files() {
    let dir = TestDir::new();
    let state = AppState::new();
    assert!(connect(&state, &dir.request(true)).await.is_err());
    assert!(!dir.0.exists());
    assert!(execute(&state, ENGINE, "RETURN 1").await.is_err());
}

#[tokio::test]
async fn embedded_round_trip() {
    let dir = TestDir::new();
    let state = AppState::new();
    assert!(
        connect(&state, &dir.request(false))
            .await
            .unwrap()
            .auto_created
    );
    let query = |cypher| execute(&state, ENGINE, cypher);
    for statement in [
        "CREATE NODE TABLE Person(id INT64, name STRING, PRIMARY KEY(id))",
        "CREATE NODE TABLE City(id INT64, name STRING, PRIMARY KEY(id))",
        "CREATE REL TABLE LIVES_IN(FROM Person TO City, since INT64)",
        "CREATE (a:Person {id:1, name:'Alice'}), (b:City {id:2, name:'Shanghai'})",
        "MATCH (a), (b) WHERE id(a)=internal_id(0,0) AND id(b)=internal_id(1,0) CREATE (a)-[:LIVES_IN {since:2010}]->(b)",
        "MATCH (a), (b) WHERE id(a)=internal_id(0,0) AND id(b)=internal_id(1,0) CREATE (a)-[:LIVES_IN {since:2012}]->(b)",
    ] {
        query(statement).await.unwrap();
    }
    let stats = get_schema_stats(&state, ENGINE).await.unwrap();
    assert_eq!((stats.total_nodes, stats.total_edges), (2, 2));
    let result = query("MATCH (a)-[r]->(b) RETURN a, r, b, id(r) AS atlas_rel_id ORDER BY r.since")
        .await
        .unwrap();
    assert_eq!(result.nodes.len(), 2);
    assert_eq!(result.edges.len(), 2);
    assert_eq!(result.columns, ["a", "r", "b", "atlas_rel_id"]);
    assert_eq!(result.rows[0][0]["id"], "0:0");
    assert_eq!(result.rows[0][2]["id"], "1:0");
    assert_eq!(result.rows[0][1]["id"], result.rows[0][3]);
    assert_ne!(result.edges[0].id, result.edges[1].id);
    let new_name =
        query("MATCH (n) WHERE id(n)=internal_id(0,0) SET n.name='Bob' RETURN n.name AS name")
            .await
            .unwrap();
    assert_eq!(new_name.rows, [vec![json!("Bob")]]);
    let names = query("MATCH (n) RETURN n.name AS name ORDER BY n.id")
        .await
        .unwrap();
    assert_eq!(names.rows, [vec![json!("Bob")], vec![json!("Shanghai")]]);
    let rel_id = result.edges[0].id.replace(':', ",");
    execute(
        &state,
        ENGINE,
        &format!("MATCH ()-[r:LIVES_IN]->() WHERE id(r)=internal_id({rel_id}) DELETE r"),
    )
    .await
    .unwrap();
    let path = query("MATCH p=()-[]->() RETURN p").await.unwrap();
    assert_eq!(path.edges.len(), 1);
    assert_eq!(path.edges[0].properties["since"], 2012);
    disconnect(&state, ENGINE).await.unwrap();
    assert!(connect(&state, &dir.request(true)).await.unwrap().read_only);
    assert!(query("CREATE (n:Person {id:9})").await.is_err());
    assert_eq!(
        query("MATCH (n) RETURN count(*) AS c").await.unwrap().rows[0][0],
        2
    );
    disconnect(&state, ENGINE).await.unwrap();
}

#[cfg(feature = "neo4j")]
#[tokio::test]
#[ignore = "需要独立测试库 NEO4J_URI、NEO4J_USER、NEO4J_PASSWORD"]
async fn switching_engines_keeps_neo4j_database() {
    let dir = TestDir::new();
    let state = AppState::new();
    let remote = ConnectRequest {
        is_neo4j: true,
        db_type: Some("neo4j".into()),
        uri: Some(std::env::var("NEO4J_URI").unwrap()),
        user: Some(std::env::var("NEO4J_USER").unwrap()),
        password: Some(std::env::var("NEO4J_PASSWORD").unwrap()),
        lbug_path: None,
        kuzu_path: None,
        database: Some("neo4j".to_owned()),
        read_only: None,
    };
    connect(&state, &remote).await.unwrap();
    connect(&state, &dir.request(false)).await.unwrap();
    let inspect = || execute(&state, "neo4j", "CALL db.info() YIELD name RETURN name");
    assert_eq!(inspect().await.unwrap().rows[0][0], "neo4j");
    disconnect(&state, ENGINE).await.unwrap();
    assert_eq!(inspect().await.unwrap().rows[0][0], "neo4j");
    disconnect(&state, "neo4j").await.unwrap();
}
