# 二、整体架构

> **对应代码**：`src-tauri/src/lib.rs`、`src-tauri/src/database/mod.rs`、`src/App.tsx`
> **维护提示**：新增 Tauri 命令或数据库引擎时同步更新架构图和本文档。

## 1、分层架构总览

AtlasGraph 采用经典的 Tauri 分层架构，前端与后端通过 Tauri IPC 通信：

```
+----------------------------------------------------------+
|                     前端 (React + TypeScript)              |
|  +----------+  +-----------+  +----------+  +----------+ |
|  | Connect  |  | Query     |  | Result   |  | Detail   | |
|  | View     |  | Editor    |  | Panel    |  | Panel    | |
|  +----------+  +-----------+  +----------+  +----------+ |
|       |              |              |              |       |
|  +----------------------------------------------------+  |
|  |           Zustand Stores (dbStore / graphStore /    |  |
|  |                      uiStore)                       |  |
|  +----------------------------------------------------+  |
|       |                                                   |
|  +----------------------------------------------------+  |
|  |        useDatabaseActions (Hook: invoke 封装)       |  |
|  +----------------------------------------------------+  |
+-------|---------------------------------------------------+
        |  Tauri IPC (invoke / listen)
+-------|---------------------------------------------------+
|       v          后端 (Rust + Tauri v2)                    |
|  +----------------------------------------------------+  |
|  |           lib.rs (Tauri Command 注册)                |  |
|  |  connect_db / execute_cypher / disconnect_db / ...  |  |
|  +----------------------------------------------------+  |
|       |                                                   |
|  +----------------------------------------------------+  |
|  |        database/mod.rs (Facade 门面)                 |  |
|  |  connect() / execute() / disconnect() / ...         |  |
|  +----------------------------------------------------+  |
|       |              |              |                      |
|  +----------+  +----------+  +----------+                |
|  | neo4j.rs |  | lbug.rs  |  | kuzu.rs  |                |
|  | (neo4rs) |  | (lbug)   |  | (kuzu)   |                |
|  +----------+  +----------+  +----------+                |
|       |              |              |                      |
|       v              v              v                      |
|   Neo4j Server   Ladybug DB     Kuzu DB                   |
|   (远程 Bolt)    (本地文件)     (本地文件)                  |
+----------------------------------------------------------+
```

## 2、数据流

### （1）查询执行流程

```
用户输入 Cypher → QueryEditor → handleExecute (Hook)
    → invoke("execute_cypher") → lib.rs → database::execute()
    → 匹配 db_type → neo4j/lbug/kuzu::execute()
    → 返回 GraphData { nodes, edges }
    → graphStore.setGraphData() → GraphCanvas 重新渲染
```

### （2）连接建立流程

```
用户填写参数 → ConnectView → handleConnect (Hook)
    → invoke("connect_db") → lib.rs → database::connect()
    → 匹配 db_type → neo4j/lbug/kuzu::connect()
    → 写入 AppState 连接池 → 返回 ConnectResponse
    → 更新 engineStates → 自动 fetchSchema + 执行初始查询
```

### （3）图谱编辑流程

```
用户点击画布创建临时节点 → tempData 增加 isTemp 实体
    → DetailPanel 展示编辑表单 → 用户填写 Label + 属性
    → handleSaveTempEntity → invoke("execute_cypher") 执行 CREATE
    → 从 tempData 移除 → 合并到 graphData → 画布更新
```

## 3、关键设计模式

### （1）Facade / Strategy 模式

`database/mod.rs` 作为门面层，根据 `db_type` 参数将请求分派到对应的引擎驱动模块。每个驱动模块实现相同的接口（`connect`、`execute`、`get_schema_stats`、`disconnect`），通过 `#[cfg(feature = "...")]` 条件编译实现策略切换。

### （2）乐观 UI 更新

前端在执行写操作（创建/编辑/删除）后，先乐观更新本地 `graphStore`，再异步发送 Cypher 到后端。若后端返回错误，通过 `graphStore.setError()` 展示错误信息。

### （3）图数据合并与去重

`mergeGraphData` 函数负责将新查询结果合并到已有图数据中。使用 `Map` 按 ID 去重节点和边，并自动补全关系端点缺失的节点（标记为 `Unknown` Label）。

### （4）多引擎 ID 处理

不同引擎的节点/关系 ID 格式不同：
- **Neo4j**：`elementId` 字符串（如 `"4:abc123:0"`）
- **Ladybug / Kuzu**：`table_id:offset` 格式（如 `"0:42"`）

前端通过 `lbugOffset()` 工具函数提取 offset 部分，用于构建正确的 Cypher WHERE 条件。

## 4、线程模型

| 层 | 线程 | 说明 |
|----|------|------|
| 前端渲染 | 主线程 | React 渲染 + 用户交互 |
| Tauri IPC | 异步 | `async fn` 命令在 Tokio 运行时执行 |
| AppState 连接池 | Tokio | `Arc<Mutex<Option<...>>>` 保护的连接实例 |
| NVL 布局 | Web Worker | `@neo4j-nvl/layout-workers` 在独立线程计算布局 |

> **注意**：`neo4rs::Graph` 和 `lbug::Database` / `kuzu::Database` 的 `Mutex` 锁在 `.await` 点持有，因此同一时刻只有一个查询能执行。这是有意为之的简单模型，避免连接池复杂性。

---
- 上一篇：[01-introduction.md](./01-introduction.md)
- 下一篇：[03-tech-stack.md](./03-tech-stack.md)
- 返回索引：[docs/README.md](../README.md)
