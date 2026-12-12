# 一、模块总览

> **对应代码** `src/`、`src-tauri/src/`、`web/`、`Dockerfile`
>
> **维护提示** 新增运行方式或调整模块分工时同步更新本页。

## 1、从功能找到代码

| 问题 | 首先检查 | 继续追踪 |
|------|----------|----------|
| 连接参数和引擎不对 | `src/components/ConnectView.tsx`、`engines/` | `src/store/dbStore.ts` |
| 切库、初始化或概览不刷新 | `src/hooks/useDatabaseActions.ts` | `src/components/SchemaView.tsx` |
| 命令没有到达后端 | `src/utils/database.ts` | 桌面查 `src-tauri/src/lib.rs`，Web 查 `web/server.mjs` |
| 图形编辑、全局搜索或邻居展开异常 | `src/hooks/useCanvasActions.ts` | `src/utils/cypher.ts`、`src/utils/dbUtils.ts` |
| 返回的行或实体不完整 | `src-tauri/src/database/neo4j.rs`、`embedded.rs` | Web 查 `web/results.mjs` |
| 图形渲染、布局或选中状态 | `src/components/GraphCanvas.tsx`、`graphElements.ts` | `src/utils/colors.ts`、`src/store/uiStore.ts` |
| 表格与导出不一致 | `src/components/ResultPanel.tsx`、`ResultTable.tsx` | `resultData.ts`、`saveResult.ts` |
| 服务模式、Neo4j 权限或查询模板 | `web/server.mjs`、`web/database.mjs` | `compose.yaml`、`.env.example` |
| 构建目标缺少某个本地引擎 | `package.json`、`scripts/tauri-runner.js` | `src-tauri/Cargo.toml`、`src-tauri/src/database/mod.rs` |

## 2、典型调用链

```text
QueryEditor / SchemaView
  -> useDatabaseActions.handleExecute
     -> queryDatabase -> command
        -> invoke("execute_cypher") -> Rust database::execute
        -> POST /api/execute_cypher -> Node.js queryPlan
     <- columns, rows, nodes, edges
  -> mergeGraph -> graphStore -> ResultPanel
```

两条后端路径只走其中一条。`viewer` 使用固定模板，Web 登录模式和桌面端支持自定义查询。图谱编辑事件走 `useCanvasActions`，因此排查 GUI 写操作时也要检查该模块构造的语句。

## 3、开发和验证入口

- [后端总览](./02-backend/01-overview.md)说明桌面命令与 Web 接口的异同。
- [前端总览](./03-frontend/01-overview.md)介绍页面结构、状态与事件。
- [构建系统](./04-build-system/01-overview.md)列出本地测试、构建与部署命令。
- [操作手册](../07-user-guide/01-manual.md)列出最终用户能执行的操作。

---
- 上一篇：[04-kuzu.md](../03-database-engines/04-kuzu.md)
- 下一篇：[01-overview.md](./02-backend/01-overview.md)
- 返回索引：[docs/README.md](../README.md)
