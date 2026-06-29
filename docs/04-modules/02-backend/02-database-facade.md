# 二、数据库门面层

> **对应代码**：`src-tauri/src/database/mod.rs`
> **维护提示**：修改 Facade 接口或共享类型时同步更新本文档。

## 1、概述

`database/mod.rs` 是整个数据库子系统的门面（Facade），承担以下职责：

1. **共享类型定义**：请求/响应结构体、图数据结构、Schema 统计结构
2. **AppState 管理**：各引擎的连接实例和连接信息
3. **Facade 分派**：根据 `db_type` 将请求路由到对应引擎驱动
4. **通用工具函数**：写查询判断、RETURN 别名提取、关键字位置查找

## 2、共享类型

### （1）请求结构

```rust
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

pub struct QueryRequest {
    pub query: String,
    pub db_type: Option<String>,
}
```

### （2）响应结构

```rust
pub struct ConnectResponse {
    pub message: String,       // 连接结果描述
    pub read_only: bool,       // 是否只读模式
    pub auto_created: bool,    // 是否自动创建了新库
}

pub struct GraphData {
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
}

pub struct GraphNode {
    pub id: String,
    pub properties: Value,     // serde_json::Value，包含 _labels
}

pub struct GraphEdge {
    pub id: String,
    pub source: String,
    pub target: String,
    pub label: String,
    pub properties: Value,
}

pub struct DatabaseInfo {
    pub name: String,
    pub is_default: bool,
    pub status: String,
}

pub struct SchemaStats {
    pub total_nodes: i64,
    pub total_edges: i64,
    pub labels: Vec<ItemCount>,
    pub rel_types: Vec<ItemCount>,
}

pub struct ItemCount {
    pub name: String,
    pub count: i64,
}
```

### （3）连接信息

```rust
pub struct ConnectionInfo {
    pub is_neo4j: bool,
    pub connected: bool,
    pub read_only: bool,
    pub db_type: String,
    pub uri: String,
    pub user: String,
    pub database: String,
    pub path: String,          // Ladybug/Kuzu 本地路径
}
```

## 3、AppState

```rust
pub struct AppState {
    #[cfg(feature = "neo4j")]
    pub neo4j_graph: Arc<Mutex<Option<neo4rs::Graph>>>,
    #[cfg(feature = "lbug")]
    pub lbug_db: Arc<Mutex<Option<::lbug::Database>>>,
    #[cfg(feature = "kuzu")]
    pub kuzu_db: Arc<Mutex<Option<::kuzu::Database>>>,
    pub connection_info: Arc<Mutex<ConnectionInfo>>,
}
```

各引擎连接实例通过 `#[cfg(feature = "...")]` 条件编译，未启用的引擎不会占用内存。

## 4、Facade 分派

### （1）connect

```rust
pub async fn connect(state: &AppState, req: &ConnectRequest) -> Result<ConnectResponse, AppError> {
    let db_type = req.db_type.clone().unwrap_or_else(|| {
        if req.is_neo4j { "neo4j".to_string() } else { "lbug".to_string() }
    });
    match db_type.as_str() {
        #[cfg(feature = "neo4j")]  "neo4j" => neo4j::connect(state, req).await,
        #[cfg(feature = "lbug")]   "lbug"  => lbug::connect(state, req).await,
        #[cfg(feature = "kuzu")]   "kuzu"  => kuzu::connect(state, req).await,
        other => Err(AppError::SystemError(format!("不支持的数据库类型: {}", other))),
    }
}
```

### （2）execute

执行前先检查连接状态：

```rust
pub async fn execute(state: &AppState, db_type: &str, cypher: &str) -> Result<GraphData, AppError> {
    if !is_connected(state, db_type).await {
        return Err(AppError::ConnectionError(format!("{} 尚未连接", db_type)));
    }
    match db_type { /* 分派到各引擎 */ }
}
```

### （3）其他 Facade 方法

| 方法 | Neo4j | Ladybug | Kuzu | 说明 |
|------|-------|---------|------|------|
| `list_databases` | `SHOW DATABASES` | 返回默认 | 返回默认 | 列出可用数据库 |
| `switch_database` | 更新 `database` 字段 | 不支持 | 不支持 | 切换目标数据库 |
| `get_schema_stats` | 4 条查询 | `show_tables()` | `show_tables()` | 获取 Schema 统计 |
| `disconnect` | 清除 `neo4j_graph` | 清除 `lbug_db` | 清除 `kuzu_db` | 断开连接 |

## 5、通用工具函数

### （1）is_write_query

```rust
pub fn is_write_query(cypher: &str) -> bool {
    let upper = cypher.to_uppercase();
    ["CREATE", "MERGE", "SET ", "DELETE", "REMOVE", "DETACH"]
        .iter().any(|kw| upper.contains(kw))
}
```

通过关键字检测判断 Cypher 是否为写查询。注意 `"SET "` 带尾部空格，避免误匹配 `RESET` 等。

### （2）extract_return_aliases

```rust
pub fn extract_return_aliases(cypher: &str) -> Vec<String>
```

解析 `RETURN` 子句中的别名列表。支持：
- `RETURN n, m` → `["n", "m"]`
- `RETURN n AS node, r AS rel` → `["node", "rel"]`
- `RETURN n.name` → `["n"]`
- 无 RETURN 时返回默认别名集：`["n", "m", "a", "b", "c", "r", "p", "node", "rel", "edge"]`

### （3）find_keyword_pos

```rust
pub fn find_keyword_pos(haystack: &str, keyword: &str) -> Option<usize>
```

在字符串中查找 Cypher 关键字的位置，使用全词匹配（前后必须是非标识符字符）。

---
- 上一篇：[01-overview.md](./01-overview.md)
- 下一篇：[03-tauri-commands.md](./03-tauri-commands.md)
- 返回索引：[docs/README.md](../../README.md)
