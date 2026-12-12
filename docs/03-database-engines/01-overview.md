# 一、数据库引擎总览

> **对应代码** `src-tauri/Cargo.toml`、`src-tauri/src/database/`、`web/database.mjs`
>
> **维护提示** 驱动或响应字段变化时同步更新对照表。

## 1、接入方式

| 特性 | [Neo4j](./02-neo4j.md) | [Ladybug](./03-ladybug.md) | [Kuzu](./04-kuzu.md) |
|------|-------|---------|------|
| 数据位置 | 通过 Bolt 访问数据库服务 | 桌面端本地路径 | 桌面端本地路径 |
| 桌面 feature | `neo4j`，默认启用 | `lbug`，默认启用 | `kuzu`，按需启用 |
| 桌面驱动 | `neo4rs` | `lbug` | `kuzu` |
| Web 支持 | 使用 `neo4j-driver` | 无 | 无 |
| 业务库选择 | 桌面端可切换有权访问的库，Web 端由服务端配置 | 每次连接一个路径 | 每次连接一个路径 |
| 只读策略 | 账号授权，Web 另有固定模板浏览模式 | 打开已有库时设置只读 | 打开已有库时设置只读 |
| 创建空库 | 先在数据库服务中准备 | 读写模式下可自动创建 | 读写模式下可自动创建 |
| 建模方式 | 按标签、关系类型和属性建模 | 先定义节点表和关系表 | 先定义节点表和关系表 |

需要多人浏览已有数据时，可部署 Neo4j 和 Web 服务。只在单机操作文件时，按**文件所属引擎**选择桌面构建。Ladybug 与 Kuzu 共用一套前端和 Rust 适配逻辑，这不代表两种数据库文件可以互换。

## 2、编译约束

默认桌面构建支持 `neo4j + lbug`。如果需要 Kuzu，将 `package.json` 里的 `atlasConfig.features` 改为 `["neo4j", "kuzu"]`。两个嵌入式引擎的 C++ 静态依赖存在同名符号，`scripts/tauri-runner.js` 和 Rust 的 `compile_error!` 都会拒绝同时启用它们。可用组合见 [Feature Flags](../04-modules/04-build-system/02-feature-flags.md)。

## 3、统一结果结构

| 字段 | 含义 |
|------|------|
| `columns` | 查询返回的列名，以此顺序解释 `rows` 中的单元格 |
| `rows` | 结果行，保留聚合值、空值、属性、嵌套数据及图对象 |
| `nodes` | 按节点 ID 去重后的节点列表，`properties._labels` 表示标签 |
| `edges` | 按关系 ID 去重后的关系列表，`source` 和 `target` 表示存储方向 |
| `truncated` | Web 查询在返回上限处截断时为 `true` |

一行可以包含整条路径，同一个节点也可以出现在多行。需要核对行数时看 Table，需要浏览去重后的实体关系时看 Graph。仅返回 `count(*)` 的查询不会产生节点。

Rust 端的请求分派和连接生命周期见[数据库门面](../04-modules/02-backend/02-database-facade.md)。

---
- 上一篇：[03-configuration.md](../02-getting-started/03-configuration.md)
- 下一篇：[02-neo4j.md](./02-neo4j.md)
- 返回索引：[docs/README.md](../README.md)
