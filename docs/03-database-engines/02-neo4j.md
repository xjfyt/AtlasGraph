# 二、Neo4j 远程驱动

> **对应代码**：`src-tauri/src/database/neo4j.rs`
> **维护提示**：Neo4j 驱动逻辑变更时同步更新本文档。

## 1、概述

Neo4j 驱动通过 Bolt 协议连接远程 Neo4j 数据库服务器。使用 `neo4rs` crate（v0.8）作为 Rust 原生 Bolt 协议客户端，支持完整的 Cypher 查询语法和多数据库切换。

## 2、连接流程

```rust
// neo4j::connect() 核心逻辑
pub async fn connect(state: &AppState, req: &ConnectRequest) -> Result<ConnectResponse, AppError> {
    // 1. 参数校验（URI 和密码不能为空）
    // 2. 构建 ConfigBuilder → uri, user, password, db
    // 3. Graph::connect(config) 建立 Bolt 连接
    // 4. 执行 "RETURN 1 AS ping" 验证连接
    // 5. 写入 AppState.neo4j_graph 和 connection_info
}
```

### （1）连接参数

| 参数 | 来源 | 默认值 | 说明 |
|------|------|--------|------|
| `uri` | `ConnectRequest.uri` | （必填） | Bolt 地址，如 `neo4j://localhost:7687` |
| `user` | `ConnectRequest.user` | `"neo4j"` | 用户名 |
| `password` | `ConnectRequest.password` | （必填） | 密码 |
| `database` | `ConnectRequest.database` | `"neo4j"` | 目标数据库名 |

### （2）连接验证

连接建立后会执行 `RETURN 1 AS ping` 查询验证连通性。如果验证失败，返回 `ConnectionError`。

### （3）连接状态

连接成功后，`AppState.connection_info` 更新为：

```rust
ConnectionInfo {
    is_neo4j: true,
    db_type: "neo4j",
    connected: true,
    read_only: false,    // Neo4j 驱动不支持只读模式
    uri: "neo4j://...",
    user: "neo4j",
    database: "neo4j",
}
```

## 3、查询执行

### （1）读查询

```rust
// neo4j::execute()
graph.execute_on(&db, query(cypher))  // 指定数据库执行
```

读查询直接在指定数据库上执行，遍历结果行提取节点、关系和路径。

### （2）写查询

```rust
// neo4j::execute_write()
let txn = graph.start_txn_on(db).await?;  // 开启事务
txn.execute(query(cypher)).await?;          // 在事务中执行
// 遍历结果...
txn.commit().await?;                        // 提交事务
// 失败时自动 rollback
```

写查询通过事务执行，确保原子性。`is_write_query()` 函数通过检测 Cypher 中是否包含 `CREATE`、`MERGE`、`SET`、`DELETE`、`REMOVE`、`DETACH` 等关键字来判断。

### （3）结果解析

`process_row()` 函数遍历每一行的返回别名，尝试按以下类型提取：

| 类型 | 处理方式 |
|------|---------|
| `neo4rs::Node` | 提取 ID、属性、Labels → `GraphNode` |
| `neo4rs::Relation` | 提取 ID、起止节点、类型、属性 → `GraphEdge` |
| `neo4rs::Path` | 遍历路径中的节点和关系，递归提取 |

Bolt 类型到 JSON 的转换（`bolt_to_json`）：

| BoltType | JSON |
|----------|------|
| `Null` | `null` |
| `Boolean` | `true` / `false` |
| `Integer` | number |
| `Float` | number |
| `String` | string |
| `List` | array |
| `Map` | object |
| `Bytes` | number array |

## 4、多数据库支持

### （1）列出数据库

```rust
// neo4j::list_databases()
graph.execute_on("system", query("SHOW DATABASES"))
```

在 `system` 数据库上执行 `SHOW DATABASES`，过滤掉 `system` 本身，返回 `DatabaseInfo` 列表。

### （2）切换数据库

```rust
// neo4j::switch_database()
connection_info.database = db_name;  // 仅更新目标数据库名
```

切换数据库仅更新 `connection_info` 中的 `database` 字段，后续查询会通过 `execute_on(&db, ...)` 指定目标数据库。

## 5、Schema 统计

`get_schema_stats()` 执行以下查询：

| 查询 | 获取数据 |
|------|---------|
| `MATCH (n) RETURN count(n) AS c` | 总节点数 |
| `MATCH ()-[r]->() RETURN count(r) AS c` | 总关系数 |
| `MATCH (n) WITH labels(n) AS labels UNWIND labels AS label RETURN label, count(*) AS c` | 各 Label 计数 |
| `MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS c` | 各关系类型计数 |

结果按计数降序排列。

## 6、断开连接

```rust
// database::disconnect() 中 Neo4j 分支
let mut graph = state.neo4j_graph.lock().await;
*graph = None;  // 释放 Graph 实例
```

断开连接时将 `neo4j_graph` 设为 `None`，`neo4rs::Graph` 的 `Drop` 实现会关闭底层 TCP 连接。

## 7、前端 ID 处理

Neo4j 的节点/关系 ID 格式为 `elementId` 字符串（如 `"4:abc123:0"`）。前端在构建 Cypher 时使用：

```typescript
// Neo4j 节点定位
`MATCH (n) WHERE elementId(n) = '${id}' OR toString(id(n)) = '${id}' ...`

// Neo4j 关系定位
`MATCH ()-[r]-() WHERE elementId(r) = '${id}' OR toString(id(r)) = '${id}' ...`
```

使用 `elementId` 和 `toString(id())` 双重匹配，兼容不同 Neo4j 版本。

---
- 上一篇：[01-overview.md](./01-overview.md)
- 下一篇：[03-ladybug.md](./03-ladybug.md)
- 返回索引：[docs/README.md](../README.md)
