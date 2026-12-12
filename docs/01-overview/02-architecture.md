# 二、整体架构

> **对应代码** `src/utils/database.ts`、`src/hooks/`、`src-tauri/src/database/`、`web/`
>
> **维护提示** 更新连接策略、命令契约或状态切换时检查本页。

## 1、共享前端与两条访问路径

```text
React + Zustand + Cytoscape.js
          |
 useDatabaseActions / useCanvasActions
          |
 src/utils/database.ts
          |
          +-- Tauri IPC --> src-tauri/src/lib.rs --> database/mod.rs
          |                                         |-- Neo4j (Bolt)
          |                                         +-- Ladybug or Kuzu (local)
          |
          +-- HTTP /api/* --> web/server.mjs --> web/database.mjs
                                                    +-- Neo4j (Bolt)
```

`command()` 使用 `isTauri()` 判断运行环境。桌面端通过 `invoke` 调用 Rust 命令。普通浏览器访问同源 HTTP 接口，正式部署时 Node.js 同时提供 `dist/` 静态资源和 `/api/`。数据库凭据无需编入前端构建。

## 2、连接和查询

1. 桌面端先调用 `show_window`、`get_supported_dbs`，只显示编译时启用的引擎。Web 端先读取 `GET /api/config`。只读模式自动连接，登录模式等待用户提交 Neo4j 账号。
2. `handleConnect()` 调用 `connect_db`。桌面 Neo4j 连接成功后尝试列出可见的业务库。Web 端使用管理员设定的业务库。新建嵌入式库会提示先建表。
3. 已有数据库建立连接后，前端加载 Schema 统计和关系样本。若没有关系，则尝试加载节点。用户主动查询由 `handleExecute()` 处理。
4. `queryDatabase()` 收到查询行 `columns/rows` 和图元素 `nodes/edges`。`mergeGraph()` 按 ID 去重，必要时补上 `Unknown` 端点。纯标量结果可直接在 Table 中查看。
5. 切换引擎、成功切换业务库或断开时重置画布、详情和统计。过期的查询和 Schema 响应不会覆盖新工作区。

## 3、编辑与显示

用户在画布添加节点或关系后，`tempData` 暂存待填写的实体。`useCanvasActions` 负责构建查询并提交，成功返回后把真实实体合入 `graphData`。属性修改以数据库返回值为准。隐藏、清空画布和更换布局只影响本地视图。

执行新的查询会替换当前结果。搜索和邻居展开会合并图数据，不同查询的列可能不一致，合并后的 Table 因此按当前节点与关系展示。

## 4、运行边界

| 运行位置 | 连接与权限 |
|----------|------------|
| Rust 桌面端 | 每个已编译引擎有独立的连接槽。Neo4j 会话保存驱动与目标库，每个已连接的嵌入式库由一个专用线程持有 `Database` 和 `Connection`，串行执行查询，断开时等待文件锁释放。 |
| Web 只读模式 | 服务器复用账号连接池，数据库查询来自服务端固定模板。外部值只作为参数传递。所有能访问此服务的人均可查看模板返回的属性。 |
| Web 登录模式 | HTTP 数据请求使用当前访客的 Basic 凭据。驱动与会话只用于这次请求，最终由 Neo4j 决定权限。非本机访问须部署 HTTPS。 |

详细接口和数据类型见[后端总览](../04-modules/02-backend/01-overview.md)与[数据库门面](../04-modules/02-backend/02-database-facade.md)。

---
- 上一篇：[01-introduction.md](./01-introduction.md)
- 下一篇：[03-tech-stack.md](./03-tech-stack.md)
- 返回索引：[docs/README.md](../README.md)
