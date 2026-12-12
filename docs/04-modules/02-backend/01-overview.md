# 一、后端总览

> **对应代码**：`src-tauri/src/`、`web/`
> **维护提示**：新增后端顶层模块时同步更新本文档。

## 1、桌面端目录结构

```text
src-tauri/src/
├── main.rs           # 应用入口（Windows 子系统隐藏控制台）
├── lib.rs            # Tauri 命令注册 + 应用构建器
└── database/         # 数据库抽象层
    ├── mod.rs        # Facade 门面 + AppState + 共享类型 + 通用工具
    ├── error.rs      # AppError 统一错误枚举
    ├── neo4j.rs      # Neo4j Bolt 协议驱动
    ├── neo4j/projection.rs  # 识别显式 RETURN 的列名和顺序
    ├── embedded.rs   # 本地库会话、查询、值转换与统计
    ├── lbug.rs       # Ladybug 嵌入式驱动
    └── kuzu.rs       # Kuzu 嵌入式入口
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
| 嵌入式入口 | `database/lbug.rs`、`database/kuzu.rs` | 读取各自的连接参数并转发请求 |
| 共享驱动 | `database/embedded.rs` | 打开本地数据库、执行同步调用、解析返回值和计算统计 |

## 4、桌面端异步模型

Tauri 命令使用 `async fn`。每个可用的数据库引擎对应 `AppState` 中的独立连接槽。Neo4j 的 `Session` 把连接池与业务库名放在一起，切库与执行语句使用同一把锁。

Ladybug 和 Kuzu 为打开的本地库保留专用线程。线程持有 `Database` 及借用它的 `Connection`，通过队列串行处理同步查询。命令使用 `oneshot` 异步等待结果，图投影等会话状态在两次调用间保持有效。断开时先关闭队列，工作线程依次释放连接和数据库，再通知命令返回。

## 5、Web 服务目录与接口

| 文件 | 作用 |
|------|------|
| `web/server.mjs` | 解析环境变量、提供静态文件、处理同源 JSON 请求、设置响应头与请求上限 |
| `web/database.mjs` | 校验命令和模板、处理 Basic 凭据、管理 Neo4j 连接、映射错误 |
| `web/results.mjs` | 逐行处理 Neo4j 结果，提取图元素并保留列和行 |
| `web/test/server.test.mjs` | HTTP、查询模板、转换规则和可选的 Neo4j 集成测试 |

`GET /healthz` 仅用于进程探活。`GET /api/config` 返回 `mode` 与 `database`。其他数据命令使用 `POST /api/{command}`，请求体为 `application/json`。例如，在本地只读部署上使用以下命令查看关系样本。

```bash
curl -fsS http://127.0.0.1:18080/api/execute_cypher \
  -H 'Content-Type: application/json' \
  -d '{"request":{"template":"relationships","type":"WORKS_ON","limit":5}}'
```

在原始演示数据中，`WORKS_ON` 共有 4 条关系。上述请求返回 4 行、5 个去重节点和 4 条边。若已经修改过演示库，请以当前数据为准。

| 模板名 | 参数 | 内容 |
|--------|------|------|
| `nodes` | 可选 `label` | 返回节点 |
| `relationships` | 可选 `type` | 返回带方向的单跳路径 |
| `search` | `text` | 在名称、标题、文件名、值或代码中检索子串 |
| `neighbors` | `ids` | 展开一到两个节点的直接邻居，值为 Web 返回的 `elementId` |
| `stats` | 无必填参数 | 按标签统计节点数 |

所有模板均接受正整数 `limit`，默认 25，实际返回受服务端限制。只读模式不接受 `query` 字段。登录模式下，数据请求携带访客的凭据，自定义查询可传 `{"request":{"query":"RETURN 1 AS ok"}}`。此时请按照[部署手册](../../07-user-guide/02-web.md)配置 HTTPS 并限制数据库账号权限。

---
- 上一篇：[01-overview.md](../01-overview.md)
- 下一篇：[02-database-facade.md](./02-database-facade.md)
- 返回索引：[docs/README.md](../../README.md)
