# 一、后端总览

> **对应代码**：`src-tauri/src/`
> **维护提示**：新增后端顶层模块时同步更新本文档。

## 1、目录结构

```
src-tauri/src/
├── main.rs           # 应用入口（Windows 子系统隐藏控制台）
├── lib.rs            # Tauri 命令注册 + 应用构建器
└── database/         # 数据库抽象层
    ├── mod.rs        # Facade 门面 + AppState + 共享类型 + 通用工具
    ├── error.rs      # AppError 统一错误枚举
    ├── neo4j.rs      # Neo4j Bolt 协议驱动
    ├── lbug.rs       # Ladybug 嵌入式驱动
    └── kuzu.rs       # Kuzu 嵌入式驱动
```

## 2、入口文件

### （1）main.rs

```rust
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri_app_lib::run()
}
```

- `windows_subsystem = "windows"` 在 release 模式下隐藏 Windows 控制台窗口
- 调用 `lib.rs` 中导出的 `run()` 函数

### （2）lib.rs

`run()` 函数完成以下初始化：

1. 注册 Tauri 插件（`tauri_plugin_fs`、`tauri_plugin_dialog`、`tauri_plugin_opener`）
2. 管理 `AppState`（通过 `.manage()` 注入到所有命令）
3. 注册 Tauri 命令（通过 `.invoke_handler(generate_handler![...])`）
4. 启动应用（`.run()`）

```rust
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            connect_db, list_databases, switch_database,
            execute_cypher, show_window, get_schema_stats,
            disconnect_db, get_supported_dbs,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

## 3、模块职责

| 模块 | 文件 | 职责 |
|------|------|------|
| 应用入口 | `main.rs` | 启动入口，Windows 控制台隐藏 |
| 命令注册 | `lib.rs` | Tauri 命令定义与注册，插件初始化 |
| 数据库门面 | `database/mod.rs` | AppState、共享类型、Facade 分派、通用工具 |
| 错误处理 | `database/error.rs` | AppError 枚举定义与序列化 |
| Neo4j 驱动 | `database/neo4j.rs` | Neo4j 连接、查询、Schema 统计 |
| Ladybug 驱动 | `database/lbug.rs` | Ladybug 连接、查询、Schema 统计 |
| Kuzu 驱动 | `database/kuzu.rs` | Kuzu 连接、查询、Schema 统计 |

## 4、依赖关系

```
lib.rs
  ├── database/mod.rs (AppState, 类型, Facade)
  │     ├── database/error.rs (AppError)
  │     ├── database/neo4j.rs (#[cfg(feature = "neo4j")])
  │     │     └── neo4rs crate
  │     ├── database/lbug.rs (#[cfg(feature = "lbug")])
  │     │     └── lbug crate
  │     └── database/kuzu.rs (#[cfg(feature = "kuzu")])
  │           └── kuzu crate
  └── tauri crate + plugins
```

## 5、异步模型

所有 Tauri 命令声明为 `async fn`，在 Tokio 运行时中执行。`AppState` 中的连接实例通过 `Arc<Mutex<Option<T>>>` 保护：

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

> **注意**：`Mutex` 锁在 `.await` 点持有，因此同一引擎的连接同一时刻只能执行一个操作。这是有意为之的简单模型。

---
- 上一篇：[01-overview.md](../01-overview.md)
- 下一篇：[02-database-facade.md](./02-database-facade.md)
- 返回索引：[docs/README.md](../../README.md)
