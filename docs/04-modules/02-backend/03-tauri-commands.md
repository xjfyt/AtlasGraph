# 三、Tauri 命令

> **对应代码**：`src-tauri/src/lib.rs`
> **维护提示**：新增或修改 Tauri 命令时同步更新本文档。

## 1、命令注册

所有 Tauri 命令在 `lib.rs` 中定义并通过 `generate_handler!` 宏注册：

```rust
.invoke_handler(tauri::generate_handler![
    connect_db,
    list_databases,
    switch_database,
    execute_cypher,
    show_window,
    get_schema_stats,
    disconnect_db,
    get_supported_dbs,
])
```

## 2、命令清单

### （1）get_supported_dbs

```rust
#[tauri::command]
async fn get_supported_dbs() -> Result<Vec<String>, String>
```

| 项目 | 说明 |
|------|------|
| 参数 | 无 |
| 返回 | `Vec<String>` — 编译时启用的数据库引擎列表 |
| 前端调用 | `invoke<string[]>("get_supported_dbs")` |
| 用途 | 应用启动时获取可用引擎，动态显示连接面板 |

根据 `#[cfg(feature = "...")]` 条件编译返回启用的引擎名（`"neo4j"`、`"lbug"`、`"kuzu"`）。

### （2）connect_db

```rust
#[tauri::command]
async fn connect_db(
    state: State<'_, AppState>,
    request: ConnectRequest,
) -> Result<ConnectResponse, AppError>
```

| 项目 | 说明 |
|------|------|
| 参数 | `ConnectRequest` — 连接参数（URI/路径/密码/只读等） |
| 返回 | `ConnectResponse` — 连接结果消息、只读标志、自动创建标志 |
| 前端调用 | `invoke<ConnectResponse>("connect_db", { request })` |
| 用途 | 建立数据库连接 |

### （3）execute_cypher

```rust
#[tauri::command]
async fn execute_cypher(
    state: State<'_, AppState>,
    request: QueryRequest,
) -> Result<GraphData, AppError>
```

| 项目 | 说明 |
|------|------|
| 参数 | `QueryRequest` — Cypher 查询文本 + 可选 db_type |
| 返回 | `GraphData` — 节点和边的列表 |
| 前端调用 | `invoke<GraphData>("execute_cypher", { request: { query, db_type } })` |
| 用途 | 执行 Cypher 查询并返回图数据 |

`db_type` 默认为 `"lbug"`（当未指定时）。

### （4）list_databases

```rust
#[tauri::command]
async fn list_databases(
    state: State<'_, AppState>,
    db_type: String,
) -> Result<Vec<DatabaseInfo>, AppError>
```

| 项目 | 说明 |
|------|------|
| 参数 | `db_type` — 引擎名称 |
| 返回 | `Vec<DatabaseInfo>` — 数据库列表（名称、是否默认、状态） |
| 前端调用 | `invoke<Vec<DatabaseInfo>>("list_databases", { dbType })` |
| 用途 | 连接成功后列出可用数据库（仅 Neo4j 支持多数据库） |

### （5）switch_database

```rust
#[tauri::command]
async fn switch_database(
    state: State<'_, AppState>,
    db_type: String,
    db_name: String,
) -> Result<String, AppError>
```

| 项目 | 说明 |
|------|------|
| 参数 | `db_type`、`db_name` — 引擎名称和目标数据库名 |
| 返回 | `String` — 切换结果消息 |
| 前端调用 | `invoke<string>("switch_database", { dbType, dbName })` |
| 用途 | 切换到指定数据库（仅 Neo4j 支持） |

### （6）get_schema_stats

```rust
#[tauri::command]
async fn get_schema_stats(
    state: State<'_, AppState>,
    db_type: String,
) -> Result<SchemaStats, AppError>
```

| 项目 | 说明 |
|------|------|
| 参数 | `db_type` — 引擎名称 |
| 返回 | `SchemaStats` — 节点/关系总数 + 各 Label/RelType 计数 |
| 前端调用 | `invoke<SchemaStats>("get_schema_stats", { dbType })` |
| 用途 | 获取当前数据库的 Schema 统计信息 |

### （7）disconnect_db

```rust
#[tauri::command]
async fn disconnect_db(
    state: State<'_, AppState>,
    db_type: String,
) -> Result<String, AppError>
```

| 项目 | 说明 |
|------|------|
| 参数 | `db_type` — 引擎名称 |
| 返回 | `String` — 断开结果消息 |
| 前端调用 | `invoke<string>("disconnect_db", { dbType })` |
| 用途 | 断开指定引擎的数据库连接 |

### （8）show_window

```rust
#[tauri::command]
async fn show_window(window: tauri::Window)
```

| 项目 | 说明 |
|------|------|
| 参数 | `window` — Tauri 窗口实例（自动注入） |
| 返回 | 无 |
| 前端调用 | `invoke("show_window")` |
| 用途 | 前端加载完成后显示窗口（避免白屏闪烁） |

## 3、前端调用封装

前端通过 `@tauri-apps/api` 的 `invoke` 函数调用后端命令。业务逻辑封装在 `useDatabaseActions` Hook 中：

```typescript
// src/hooks/useDatabaseActions.ts
const handleExecute = async (queryText: string, engine: string) => {
    const result = await invoke("execute_cypher", {
        request: { query: queryText, db_type: engine },
    });
    // 处理结果...
};
```

## 4、错误传递

所有命令返回 `Result<T, AppError>`。Tauri 会将 `AppError` 序列化为字符串（通过 `Serialize` trait）传递给前端。前端在 `catch` 中接收错误字符串，通过 `friendlyDbError()` 翻译为用户友好的提示。

---
- 上一篇：[02-database-facade.md](./02-database-facade.md)
- 下一篇：[04-error-handling.md](./04-error-handling.md)
- 返回索引：[docs/README.md](../../README.md)
