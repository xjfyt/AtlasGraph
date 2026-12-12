use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::Arc;
use tokio::sync::Mutex;

#[cfg(all(feature = "kuzu", feature = "lbug"))]
compile_error!(
    "feature `kuzu` 与 `lbug` 不能同时启用：lbug 派生自 kuzu，二者静态链接的 CRoaring / Parquet 等 C/C++ 依赖会在链接阶段符号冲突（ld: symbol(s) not found）。\
     请在 package.json 的 atlasConfig.features 中只保留其中一个（推荐：neo4j + lbug，或 neo4j + kuzu）。"
);

#[cfg(any(feature = "lbug", feature = "kuzu"))]
mod embedded;
#[cfg(feature = "kuzu")]
pub mod kuzu;
#[cfg(feature = "lbug")]
pub mod lbug;
#[cfg(feature = "neo4j")]
pub mod neo4j;

pub mod error;
pub use error::AppError;

// ===== 请求/响应结构 =====

#[derive(Serialize, Deserialize, Clone)]
pub struct ConnectRequest {
    pub is_neo4j: bool,
    pub db_type: Option<String>,
    pub uri: Option<String>,
    pub user: Option<String>,
    pub password: Option<String>,
    pub lbug_path: Option<String>,
    pub kuzu_path: Option<String>,
    pub database: Option<String>,
    pub read_only: Option<bool>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct QueryRequest {
    pub query: String,
    pub db_type: Option<String>,
}

#[derive(Serialize, Debug, Clone)]
pub struct ConnectResponse {
    pub message: String,
    pub read_only: bool,
    pub auto_created: bool,
}

#[derive(Default, Serialize, Debug, Clone)]
pub struct GraphData {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<Value>>,
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
}

#[derive(Serialize, Debug, Clone)]
pub struct GraphNode {
    pub id: String,
    pub properties: Value,
}

#[derive(Serialize, Debug, Clone)]
pub struct GraphEdge {
    pub id: String,
    pub source: String,
    pub target: String,
    pub label: String,
    pub properties: Value,
}

#[derive(Serialize, Debug, Clone)]
pub struct DatabaseInfo {
    pub name: String,
    pub is_default: bool,
    pub status: String,
}

#[derive(Serialize, Debug, Clone)]
pub struct SchemaStats {
    pub total_nodes: i64,
    pub total_edges: i64,
    pub labels: Vec<ItemCount>,
    pub rel_types: Vec<ItemCount>,
}

#[derive(Serialize, Debug, Clone)]
pub struct ItemCount {
    pub name: String,
    pub count: i64,
}

// ===== 连接状态 =====

#[derive(Default)]
pub struct AppState {
    #[cfg(feature = "neo4j")]
    neo4j_graph: Arc<Mutex<Option<neo4j::Session>>>,
    #[cfg(feature = "lbug")]
    pub lbug_db: Arc<Mutex<Option<::lbug::Database>>>,
    #[cfg(feature = "kuzu")]
    pub kuzu_db: Arc<Mutex<Option<::kuzu::Database>>>,
}

impl AppState {
    pub fn new() -> Self {
        Self::default()
    }
}

// ===== Facade 门面方法 =====

pub async fn connect(state: &AppState, req: &ConnectRequest) -> Result<ConnectResponse, AppError> {
    let db_type = req
        .db_type
        .as_deref()
        .unwrap_or(if req.is_neo4j { "neo4j" } else { "lbug" });

    match db_type {
        #[cfg(feature = "neo4j")]
        "neo4j" => neo4j::connect(state, req).await,
        #[cfg(feature = "lbug")]
        "lbug" => lbug::connect(state, req).await,
        #[cfg(feature = "kuzu")]
        "kuzu" => kuzu::connect(state, req).await,
        other => Err(AppError::SystemError(format!(
            "不支持的数据库类型或未编译此功能: {}",
            other
        ))),
    }
}

pub async fn execute(state: &AppState, db_type: &str, cypher: &str) -> Result<GraphData, AppError> {
    if !is_connected(state, db_type).await {
        return Err(AppError::ConnectionError(format!(
            "{} 尚未连接，请先点击「连接」按钮",
            db_type.to_uppercase()
        )));
    }

    match db_type {
        #[cfg(feature = "neo4j")]
        "neo4j" => neo4j::execute(state, cypher).await,
        #[cfg(feature = "lbug")]
        "lbug" => lbug::execute(state, cypher).await,
        #[cfg(feature = "kuzu")]
        "kuzu" => kuzu::execute(state, cypher).await,
        other => Err(AppError::SystemError(format!(
            "未编译或不支持的数据库执行: {}",
            other
        ))),
    }
}

pub async fn get_schema_stats(state: &AppState, db_type: &str) -> Result<SchemaStats, AppError> {
    if !is_connected(state, db_type).await {
        return Err(AppError::ConnectionError(format!(
            "{} 尚未连接",
            db_type.to_uppercase()
        )));
    }

    match db_type {
        #[cfg(feature = "neo4j")]
        "neo4j" => neo4j::get_schema_stats(state).await,
        #[cfg(feature = "lbug")]
        "lbug" => lbug::get_schema_stats(state).await,
        #[cfg(feature = "kuzu")]
        "kuzu" => kuzu::get_schema_stats(state).await,
        other => Err(AppError::InvalidOperation(format!(
            "不支持的数据库类型: {other}"
        ))),
    }
}

pub async fn list_databases(
    state: &AppState,
    db_type: &str,
) -> Result<Vec<DatabaseInfo>, AppError> {
    if !is_connected(state, db_type).await {
        return Err(AppError::ConnectionError(format!(
            "{} 尚未连接",
            db_type.to_uppercase()
        )));
    }

    match db_type {
        #[cfg(feature = "neo4j")]
        "neo4j" => neo4j::list_databases(state).await,
        _ => Ok(vec![DatabaseInfo {
            name: "default".into(),
            is_default: true,
            status: "online".into(),
        }]),
    }
}

pub async fn switch_database(
    state: &AppState,
    db_type: &str,
    db_name: &str,
) -> Result<String, AppError> {
    if !is_connected(state, db_type).await {
        return Err(AppError::ConnectionError(format!(
            "{} 尚未连接",
            db_type.to_uppercase()
        )));
    }

    if db_type == "neo4j" {
        #[cfg(feature = "neo4j")]
        {
            neo4j::switch_database(state, db_name).await
        }
        #[cfg(not(feature = "neo4j"))]
        {
            let _ = db_name;
            Err(AppError::InvalidOperation("不支持多数据库".into()))
        }
    } else {
        Ok("此数据库仅支持单数据库".into())
    }
}

pub async fn disconnect(state: &AppState, db_type: &str) -> Result<String, AppError> {
    match db_type {
        #[cfg(feature = "neo4j")]
        "neo4j" => {
            let mut graph = state.neo4j_graph.lock().await;
            *graph = None;
        }
        #[cfg(feature = "lbug")]
        "lbug" => {
            let mut db = state.lbug_db.lock().await;
            *db = None;
        }
        #[cfg(feature = "kuzu")]
        "kuzu" => {
            let mut db = state.kuzu_db.lock().await;
            *db = None;
        }
        other => {
            return Err(AppError::InvalidOperation(format!(
                "不支持的数据库类型: {}",
                other
            )))
        }
    }

    Ok(format!("已断开 {} 连接", db_type.to_uppercase()))
}

async fn is_connected(state: &AppState, db_type: &str) -> bool {
    match db_type {
        #[cfg(feature = "neo4j")]
        "neo4j" => state.neo4j_graph.lock().await.is_some(),
        #[cfg(feature = "lbug")]
        "lbug" => state.lbug_db.lock().await.is_some(),
        #[cfg(feature = "kuzu")]
        "kuzu" => state.kuzu_db.lock().await.is_some(),
        _ => false,
    }
}

/// JSON 数值传给 JS 后，超过安全整数范围会被舍入。
fn integer_value(value: impl Into<i128>) -> Value {
    let value = value.into();
    if value.unsigned_abs() > 9_007_199_254_740_991 {
        Value::String(value.to_string())
    } else {
        Value::from(value as i64)
    }
}
