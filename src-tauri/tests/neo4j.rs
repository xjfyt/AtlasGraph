#![cfg(feature = "neo4j")]

use serde_json::json;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri_app_lib::database::{
    connect, disconnect, execute, get_schema_stats, list_databases, switch_database, AppState,
    ConnectRequest,
};

// 仅对显式指定的独立测试实例执行。每次只操作带唯一标记的测试节点。
#[tokio::test]
#[ignore = "需要独立测试库 NEO4J_URI、NEO4J_USER、NEO4J_PASSWORD"]
async fn neo4j_round_trip() {
    let state = AppState::new();
    let req = ConnectRequest {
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
    assert!(execute(&state, "neo4j", "RETURN 1").await.is_err());
    connect(&state, &req).await.unwrap();
    let dbs = list_databases(&state, "neo4j").await.unwrap();
    assert!(dbs.iter().any(|db| db.name == "neo4j"));
    switch_database(&state, "neo4j", "neo4j").await.unwrap();
    assert!(switch_database(&state, "neo4j", "atlasgraph-missing-db")
        .await
        .is_err());
    // 切库失败时，原库仍然可用。验证无别名聚合、空值及超出 JS 安全范围的整数。
    let scalar = execute(
        &state,
        "neo4j",
        "UNWIND [1,2] AS v RETURN count(*), null AS empty, 9007199254740993 AS large",
    )
    .await
    .unwrap();
    assert_eq!(scalar.columns, ["count(*)", "empty", "large"]);
    assert_eq!(
        scalar.rows,
        [vec![json!(2), json!(null), json!("9007199254740993")]]
    );
    for limit in [0, 1] {
        let order = execute(
            &state,
            "neo4j",
            &format!(
                "CALL {{ RETURN 2 AS x }} RETURN DISTINCT [x, 1] AS z, \
                 'a, RETURN' AS `名称,列`, x AS a ORDER BY a SKIP 0 LIMIT {limit};"
            ),
        )
        .await
        .unwrap();
        assert_eq!(order.columns, ["z", "名称,列", "a"]);
        assert_eq!(order.rows.len(), limit);
        if limit == 1 {
            assert_eq!(order.rows[0], [json!([2, 1]), json!("a, RETURN"), json!(2)]);
        }
    }
    let implicit = execute(&state, "neo4j", "WITH 1 AS z, 2 AS a RETURN *")
        .await
        .unwrap();
    assert_eq!(implicit.columns, ["a", "z"]);
    assert_eq!(implicit.rows[0], [json!(2), json!(1)]);
    let batch = execute(
        &state,
        "neo4j",
        "UNWIND range(0, 450) AS i RETURN i AS rowNumber ORDER BY rowNumber",
    )
    .await
    .unwrap();
    assert_eq!(batch.rows.len(), 451);
    assert_eq!(batch.rows[450][0], 450);
    let signs = execute(&state, "neo4j", "RETURN [-17,-16,-1,0,240,255] AS ints")
        .await
        .unwrap();
    assert_eq!(signs.rows[0][0], json!([-17, -16, -1, 0, 240, 255]));
    assert!(execute(&state, "neo4j", "UNWIND [1,0] AS x RETURN 1/x")
        .await
        .is_err());

    let token = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let label = format!("AtlasGraphTest {{testId:'{token}'}}");
    let a = format!("AtlasGraphTest {{testId:'{token}', name:'A'}}");
    let b = format!("AtlasGraphTest {{testId:'{token}', name:'B'}}");
    let result = async {
        let created = execute(&state, "neo4j",
            &format!("CREATE (a:{a})-[r:ATLASGRAPH_LINK {{x:1}}]->(b:{b}) RETURN a,r,b;")).await?;
        let reverse = execute(&state, "neo4j",
            &format!("MATCH path=(b:{b})<-[:ATLASGRAPH_LINK]-(a:{a}) RETURN path AS p")).await?;
        let updated = execute(&state, "neo4j",
            &format!("MATCH (a:{a})-[r:ATLASGRAPH_LINK]->(b:{b}) SET r.x=2, b.score=7 RETURN collect({{node:b, edge:r}}) AS nested")).await?;
        let stats = get_schema_stats(&state, "neo4j").await?;
        execute(&state, "neo4j", &format!("MATCH (a:{a})-[r:ATLASGRAPH_LINK]->(b:{b}) DELETE r")).await?;
        let remaining = execute(&state, "neo4j",
            &format!("MATCH (a:{a})-[r:ATLASGRAPH_LINK]->(b:{b}) RETURN count(r) AS c")).await?;
        Ok::<_, tauri_app_lib::database::AppError>((created, reverse, updated, stats, remaining))
    }.await;
    execute(
        &state,
        "neo4j",
        &format!("MATCH (n:{label}) DETACH DELETE n"),
    )
    .await
    .unwrap();
    let after = execute(&state, "neo4j", &format!("MATCH (n:{label}) RETURN n"))
        .await
        .unwrap();
    assert!(after.nodes.is_empty() && after.rows.is_empty());
    assert_eq!(after.columns, ["n"]);
    disconnect(&state, "neo4j").await.unwrap();
    assert!(execute(&state, "neo4j", "RETURN 1").await.is_err());
    let (created, reverse, updated, stats, remaining) = result.unwrap();
    assert_eq!(created.columns, ["a", "r", "b"]);
    assert_eq!((created.nodes.len(), created.edges.len()), (2, 1));
    assert_eq!(reverse.edges[0].source, created.edges[0].source);
    assert_eq!(reverse.edges[0].target, created.edges[0].target);
    assert_eq!(reverse.rows[0][0]["nodes"][0]["properties"]["name"], "B");
    assert_eq!(updated.edges[0].properties["x"], 2);
    assert_eq!(updated.nodes[0].properties["score"], 7);
    assert!(stats
        .labels
        .iter()
        .any(|label| label.name == "AtlasGraphTest" && label.count >= 2));
    assert_eq!(remaining.rows[0][0], 0);
}
