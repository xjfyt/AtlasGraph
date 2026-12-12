# 三、状态管理

> **对应代码**：`src/store/dbStore.ts`、`src/store/graphStore.ts`、`src/store/uiStore.ts`
> **维护提示**：新增 Store 字段或修改状态逻辑时同步更新本文档。

## 1、概述

AtlasGraph 使用 Zustand 5 进行状态管理，分为三个独立的 Store：

| Store | 文件 | 职责 |
|-------|------|------|
| `dbStore` | `dbStore.ts` | 数据库连接参数与连接状态 |
| `graphStore` | `graphStore.ts` | 图谱数据、临时数据、加载/错误状态 |
| `uiStore` | `uiStore.ts` | UI 状态（主题、导航、详情、菜单等） |

每个 Store 通过 `create<Interface>((set) => ({...}))` 创建，组件通过 `useXxxStore()` Hook 消费。

## 2、dbStore

### （1）状态字段

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `mode` | `"desktop" \| "loading" \| "login" \| "viewer"` | 桌面为 `desktop`，浏览器初始为 `loading` | Web 通过 `/api/config` 获取当前模式 |
| `supportedDbs` | `string[]` | `[]` | 桌面从编译结果读取，Web 仅支持 Neo4j |
| `dbType` | `string` | `"neo4j"` | 当前选中的引擎 |
| `uri` | `string` | `"bolt://localhost:7687"` | Neo4j URI |
| `user` | `string` | `"neo4j"` | Neo4j 用户名 |
| `password` | `string` | 空字符串 | 本页内存中的凭据，不写入前端持久化存储 |
| `lbugPath` | `string` | `"./data/db/graph.lbug"` | Ladybug 路径 |
| `kuzuPath` | `string` | `"./data/db/graph.kuzu"` | Kuzu 路径 |
| `engineStates` | `Record<string, EngineConnectionState>` | 全部未连接 | 按引擎独立维护 |
| `schemaStats` | `any` | `null` | Schema 统计数据 |
| `schemaLabels` | `string[]` | `[]` | 已知的 Label 列表 |
| `schemaRelTypes` | `string[]` | `[]` | 已知的关系类型列表 |

### （2）EngineConnectionState

每个引擎独立维护连接状态：

```typescript
interface EngineConnectionState {
    connected: boolean;        // 是否已连接
    readOnly: boolean;         // 是否只读模式
    autoCreatedDb: boolean;    // 是否自动创建了新库
    openReadOnly: boolean;     // 用户勾选的只读选项
    connecting: boolean;       // 是否正在连接中
    connectMsg: { ok: boolean; text: string } | null;  // 连接结果消息
    databases: DatabaseItem[]; // 可用数据库列表
    selectedDb: string;        // 当前选中的数据库
}
```

### （3）关键操作

| 方法 | 说明 |
|------|------|
| `switchEngine(engine)` | 通过 useDatabaseActions 切换引擎并重置当前视图 |
| `updateEngineState(engine, patch)` | 更新指定引擎的连接状态（部分更新） |
| `setSchemaStats(stats)` | 设置 Schema 统计 |
| `resetSchema()` | 清空 Schema 数据 |

## 3、graphStore

### （1）状态字段

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `query` | `string` | `"MATCH (a)-[r]->(b) RETURN a, r, b LIMIT 25"` | 当前查询文本 |
| `graphData` | `GraphData` | `{ nodes: [], edges: [] }` | 当前视图数据，可含 `columns`、`rows` 和 `truncated` |
| `tempData` | `{ nodes: any[]; edges: any[] }` | `{ nodes: [], edges: [] }` | 临时实体（未保存到数据库） |
| `loading` | `boolean` | `false` | 查询加载中 |
| `error` | `string` | `""` | 错误消息 |
| `execTime` | `number \| null` | `null` | 最近一次查询执行时间（ms） |
| `drawingEdgeSource` | `string \| null` | `null` | 正在绘制的边的源节点 ID |
| `history` | `HistoryItem[]` | 桌面读取本地，Web 为空 | 查询历史（最多 50 条） |

### （2）HistoryItem

```typescript
interface HistoryItem {
    query: string;       // Cypher 查询文本
    timestamp: number;   // 执行时间戳
    nodeCount: number;   // 返回节点数
    edgeCount: number;   // 返回关系数
}
```

### （3）关键操作

| 方法 | 说明 |
|------|------|
| `setGraphData(data)` | 替换视图数据，不直接修改数据库 |
| `setTempData(data)` | 设置临时数据（覆盖） |
| `addHistory(query, nodes, edges)` | 按查询文本去重，仅桌面端写入 localStorage |
| `clearHistory()` | 清除所有历史记录 |
| `setDrawingEdgeSource(id)` | 设置/清除正在绘制的边的源节点 |

### （4）图数据合并策略

`src/utils/database.ts` 中的 `mergeGraph(data, prev?)` 先放入已有节点和关系，再用新查询中的同 ID 对象更新。缺失的关系端点补为 `Unknown` 以便绘图。单次查询保留原始结果行。多次展开合并后只保留实体集合，避免把先前查询的列当成当前视图的列。

### （5）切换上下文

`useDatabaseActions.ts` 在切换引擎、切库成功和断开时调用 `resetView()`。工作区编号递增，未完成的查询回调会检查编号再写入数据。Schema 请求同时使用序号，避免较早的请求覆盖较新的刷新结果。

## 4、uiStore

### （1）状态字段

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `themeMode` | `ThemeMode` | 从 localStorage 读取 | 主题模式 |
| `activeNav` | `string` | `"database"` | 侧边栏导航（database/history/theme） |
| `activeTab` | `string` | `"graph"` | 结果视图（graph/table/raw） |
| `sidebarCollapsed` | `boolean` | `false` | 侧边栏是否折叠 |
| `sidebarWidth` | `number` | `320` | 侧边栏宽度（px） |
| `detail` | `DetailInfo \| null` | `null` | 当前选中的实体详情 |
| `contextMenu` | `ContextMenuState \| null` | `null` | 右键菜单状态 |
| `activeTool` | `ActiveTool` | `"pointer"` | 当前活跃工具 |

### （2）ThemeMode

```typescript
type ThemeMode = "light" | "dark" | "system";
```

### （3）DetailInfo

```typescript
interface DetailInfo {
    type: "node" | "edge";
    id: string;
    label?: string;        // 关系类型
    labels?: string[];     // 节点 Labels
    source?: string;       // 关系源节点
    target?: string;       // 关系目标节点
    isTemp?: boolean;      // 是否临时实体
    properties: Record<string, any>;
}
```

### （4）ContextMenuState

```typescript
interface ContextMenuState {
    type: "node" | "edge" | "canvas";
    id: string;
    x: number;             // 菜单 X 坐标
    y: number;             // 菜单 Y 坐标
    edgeCount?: number;    // 节点关联的边数
}
```

### （5）ActiveTool

```typescript
type ActiveTool = "pointer" | "create_node" | "create_edge";
```

## 5、持久化

| 数据 | 存储方式 | 说明 |
|------|---------|------|
| 主题模式 | `localStorage("theme-mode")` | `uiStore` 初始化时读取 |
| 查询历史 | `localStorage("cypher-history")` | 仅桌面端读取和保存。Web 登录模式仅存于内存，退出时清除 |

登录账号和查询记录可能包含敏感信息。`addHistory` 跳过含有常见密钥字段名的语句，仍应避免把凭据写进 Cypher。Web 只读浏览没有自定义语句历史。

---
- 上一篇：[02-components.md](./02-components.md)
- 下一篇：[04-graph-canvas.md](./04-graph-canvas.md)
- 返回索引：[docs/README.md](../../README.md)
