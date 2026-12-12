# 二、数据库门面层

> **对应代码**：`src-tauri/src/database/mod.rs`
> **维护提示**：修改 Facade 接口或共享类型时同步更新本文档。

## 1、概述

`database/mod.rs` 是整个数据库子系统的门面（Facade），承担以下职责：

1. **共享类型定义**：请求/响应结构体、图数据结构、Schema 统计结构
2. **AppState 管理**：按引擎独立保存连接，管理 Neo4j 当前业务库
3. **Facade 分派**：根据 `db_type` 将请求路由到对应引擎驱动
4. **通用工具函数**：将超过 JavaScript 安全整数范围的值转换成十进制字符串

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
    pub columns: Vec<String>,
    pub rows: Vec<Vec<Value>>,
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

### （3）读取查询结果

`columns[i]` 对应每一行的 `rows[j][i]`。例如 `MATCH (n) RETURN count(n) AS total` 在空库中返回一行计数，图数据为空。以下是该响应的示意。

```json
{
  "columns": ["total"],
  "rows": [[0]],
  "nodes": [],
  "edges": []
}
```

桌面 Neo4j 驱动优先保留明确的 `RETURN` 列顺序和空结果列名。无法识别列名或列名与首行键集合不符时，按实际返回的列名排序。此时零行结果没有列名。详见 [Neo4j 查询结果](../../03-database-engines/02-neo4j.md)。嵌入式查询从驱动读取列名。手工合并多个查询后的前端视图可能只剩 `nodes` 和 `edges`，此时表格从图对象生成。

## 3、AppState

```rust
pub struct AppState {
    #[cfg(feature = "neo4j")]
    neo4j_graph: Arc<Mutex<Option<neo4j::Session>>>,
    #[cfg(feature = "lbug")]
    lbug_db: Arc<Mutex<Option<embedded::Session>>>,
    #[cfg(feature = "kuzu")]
    kuzu_db: Arc<Mutex<Option<embedded::Session>>>,
}
```

`neo4j::Session` 保存连接池和业务库名。`embedded::Session` 保存本地库工作线程的请求通道和关闭信号。打开本地文件不会改写 Neo4j 的目标库。各引擎连接实例通过 `#[cfg(feature = "...")]` 条件编译，未启用的引擎不会占用内存。

## 4、Facade 分派

### （1）connect

`connect()` 优先使用 `req.db_type`，未提供时根据 `req.is_neo4j` 兼容旧参数。`#[cfg(feature = "...")]` 控制具体分支，未编译的引擎返回系统错误。连接验证成功后才会替换对应的连接槽。

### （2）execute

`execute()` 先检查所选引擎的连接槽。没有连接时直接返回 `ConnectionError`，已连接时按引擎转发完整的 Cypher 语句。Neo4j 使用会话中的目标业务库，Ladybug 与 Kuzu 调用共享的 `embedded::execute()`。

### （3）其他 Facade 方法

| 方法 | Neo4j | Ladybug | Kuzu | 说明 |
|------|-------|---------|------|------|
| `list_databases` | `SHOW DATABASES` | 返回默认 | 返回默认 | 列出可用数据库 |
| `switch_database` | 验证通过后更新 `database` | 不支持 | 不支持 | 切换目标数据库 |
| `get_schema_stats` | 统计节点总数、各标签及各类关系数 | `show_tables()` | `show_tables()` | 获取 Schema 统计 |
| `disconnect` | 清除 `neo4j_graph` | 清除 `lbug_db` | 清除 `kuzu_db` | 断开连接 |

## 5、值转换与异常

`integer_value()` 将绝对值超过 `9,007,199,254,740,991` 的整数转换为十进制字符串。这样 JSON 交给 JavaScript 解析时不会发生隐式舍入。序列化结果中的 `null` 仍然是空值，不能当作字符串 `"null"` 或数字零。

Neo4j 的结果流遇到错误时返回 `AppError::QueryError`，调用方不能把此前已经读取的部分记录视作成功响应。嵌入式引擎建立连接和执行语句的错误也会通过同一错误类型传回桌面端。

---
- 上一篇：[01-overview.md](./01-overview.md)
- 下一篇：[03-tauri-commands.md](./03-tauri-commands.md)
- 返回索引：[docs/README.md](../../README.md)
