# Tauri 命令接口

> **旧版归档**　本文记录早期桌面版的实现。请查阅现行文档[Tauri 命令](../../../04-modules/02-backend/03-tauri-commands.md)。
>
> [归档目录](../../README.md) · [现行文档索引](../../../README.md)

**相关源码（现行版本）**

- [lib.rs](../../../../src-tauri/src/lib.rs)
- [useDatabaseActions.ts](../../../../src/hooks/useDatabaseActions.ts)

## 目录

1. [命令注册](#命令注册)
2. [命令列表](#命令列表)
3. [命令详解](#命令详解)
4. [状态注入](#状态注入)

## 命令注册

所有 Tauri 命令在 `lib.rs` 中定义，并通过 `generate_handler!` 宏注册：

```rust
tauri::Builder::default()
    .manage(AppState::new())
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

同时注册了三个 Tauri 插件：`tauri_plugin_fs`、`tauri_plugin_dialog`、`tauri_plugin_opener`。

## 命令列表

| 命令 | 参数 | 返回值 | 职责 |
|------|------|--------|------|
| `get_supported_dbs` | 无 | `Vec<String>` | 返回编译时启用的数据库类型列表 |
| `connect_db` | `ConnectRequest` | `ConnectResponse` | 连接指定数据库 |
| `disconnect_db` | `db_type: String` | `String` | 断开指定数据库连接 |
| `execute_cypher` | `QueryRequest` | `GraphData` | 执行 Cypher 查询 |
| `get_schema_stats` | `db_type: String` | `SchemaStats` | 获取 Schema 统计 |
| `list_databases` | `db_type: String` | `Vec<DatabaseInfo>` | 列出可用数据库 |
| `switch_database` | `db_type, db_name` | `String` | 切换到指定数据库 |
| `show_window` | `Window` | 无 | 显示窗口（移动端入口） |

## 命令详解

### get_supported_dbs

```rust
async fn get_supported_dbs() -> Result<Vec<String>, String> {
    let mut dbs = Vec::new();
    #[cfg(feature = "neo4j")] dbs.push("neo4j".to_string());
    #[cfg(feature = "lbug")] dbs.push("lbug".to_string());
    #[cfg(feature = "kuzu")] dbs.push("kuzu".to_string());
    Ok(dbs)
}
```

这是唯一不依赖 `AppState` 的命令，在应用启动时由前端调用，用于动态生成引擎切换按钮。

### connect_db

接收 `ConnectRequest`，转发到 `database::connect`。请求中的字段根据引擎类型选择性使用：

- Neo4j：使用 uri、user、password、database
- Ladybug：使用 lbug_path、read_only
- Kuzu：使用 kuzu_path、read_only

### execute_cypher

接收 `QueryRequest`，若 `db_type` 未指定则默认为 `"lbug"`。转发到 `database::execute`。

### disconnect_db

断开连接并清理状态。Facade 层将对应引擎的 `Option` 设为 `None`，并重置 `ConnectionInfo`。

## 状态注入

Tauri 通过 `State<'_, AppState>` 注入共享状态。`AppState` 在应用启动时通过 `.manage(AppState::new())` 注册。

每个命令函数的第一个参数都是 `state: State<'_, AppState>`，Tauri 框架自动处理状态的生命周期和并发访问。

前端调用示例：

```typescript
const result = await invoke("execute_cypher", {
    request: { query: cypherText, db_type: engine }
});
```

错误处理：Tauri 命令返回 `Result<T, E>` 时，`E` 会序列化为字符串传递给前端的 Promise rejection。`AppError` 实现了 `Serialize`，直接输出中文错误消息。
