# 一、前端总览

> **对应代码**：`src/`
> **维护提示**：新增前端顶层模块时同步更新本文档。

## 1、目录结构

```
src/
├── App.tsx                 # 根组件（CRUD 编排、图数据合并、事件分发）
├── App.css                 # 全局样式 + CSS 变量主题（浅色/深色）
├── main.tsx                # React 入口（StrictMode）
├── vite-env.d.ts           # Vite 类型声明
│
├── components/             # UI 组件
│   ├── engines/            # 数据库引擎连接表单
│   │   ├── types.ts        # EngineFormProps 接口定义
│   │   ├── Neo4jForm.tsx   # Neo4j 连接表单
│   │   ├── LbugForm.tsx    # Ladybug 连接表单（含只读 + 文件选择）
│   │   └── KuzuForm.tsx    # Kuzu 连接表单（含只读 + 目录选择）
│   ├── ConnectView.tsx     # 连接面板（引擎切换 + 参数 + 状态）
│   ├── Header.tsx          # 顶部状态栏（实例/数据库/用户/引擎）
│   ├── Sidebar.tsx         # 侧边栏（导航 + 可拖拽宽度调整）
│   ├── QueryEditor.tsx     # Cypher 查询编辑器（Ctrl+Enter 执行）
│   ├── ResultPanel.tsx     # 三视图切换容器（Graph/Table/RAW）
│   ├── GraphCanvas.tsx     # @neo4j-nvl 图谱画布（渲染/交互/搜索/导出）
│   ├── GraphToolbar.tsx    # 画布浮动工具栏（指针/创建节点/创建关系）
│   ├── DetailPanel.tsx     # 属性检查器面板（查看/编辑/新增属性）
│   ├── ContextMenu.tsx     # 右键上下文菜单（节点/关系/画布三态）
│   ├── HistoryView.tsx     # 查询历史面板（localStorage 持久化）
│   ├── ThemeView.tsx       # 主题切换面板（浅色/深色/跟随系统）
│   └── icons.tsx           # SVG 图标组件
│
├── store/                  # Zustand 状态管理
│   ├── dbStore.ts          # 数据库连接状态（按引擎独立维护）
│   ├── graphStore.ts       # 图谱数据 + 临时数据 + 加载/错误/历史
│   └── uiStore.ts          # UI 状态（主题/侧边栏/Tab/详情/菜单/工具）
│
├── hooks/                  # 业务 Hook
│   └── useDatabaseActions.ts  # 连接/查询/切换/Schema 获取封装
│
├── utils/                  # 工具函数
│   └── dbUtils.ts          # Cypher 转义 + ID 解析 + 错误翻译
│
└── types/                  # TypeScript 类型
    └── index.ts            # DetailInfo / HistoryItem / ThemeMode / ContextMenuState
```

## 2、技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | 19.1 | UI 框架（StrictMode） |
| TypeScript | 5.8 | 类型安全（strict 模式） |
| Vite | 7.0 | 构建工具 + HMR 开发服务器 |
| Tailwind CSS | 4.2 | 原子化 CSS（@tailwindcss/vite 插件） |
| Zustand | 5.0 | 轻量级状态管理（3 个 store） |
| @neo4j-nvl/react | 1.1 | 图谱可视化渲染 |
| lucide-react | 1.8 | 图标库 |
| clsx + tailwind-merge | 2.1 / 3.5 | 条件类名 + 合并 |

## 3、组件层次

```
App
├── Sidebar
│   ├── 导航按钮（数据库/历史/主题）
│   └── 内容区域
│       ├── ConnectView（数据库导航时）
│       │   └── Neo4jForm / LbugForm / KuzuForm
│       ├── HistoryView（历史导航时）
│       └── ThemeView（主题导航时）
│
└── main（工作区）
    ├── Header（顶部状态栏）
    ├── QueryEditor（查询编辑器）
    └── ResultPanel（结果面板）
        ├── GraphCanvas + GraphToolbar + ContextMenu（Graph 视图）
        ├── Table 视图
        ├── RAW 视图
        └── DetailPanel（属性检查器，右侧滑出）
```

## 4、状态管理概览

| Store | 文件 | 职责 |
|-------|------|------|
| `dbStore` | `store/dbStore.ts` | 引擎选择、连接参数、连接状态、Schema 统计 |
| `graphStore` | `store/graphStore.ts` | 查询文本、图数据、临时数据、加载/错误、执行时间、历史 |
| `uiStore` | `store/uiStore.ts` | 主题、导航、Tab、侧边栏、详情面板、右键菜单、活跃工具 |

## 5、关键交互流程

### （1）连接数据库

```
ConnectView → handleConnect (Hook)
    → invoke("connect_db") → 成功后
    → invoke("list_databases") → 更新 databases 列表
    → invoke("get_schema_stats") → 更新 schemaStats
    → invoke("execute_cypher") → 初始图谱加载
```

### （2）执行查询

```
QueryEditor → Ctrl+Enter → handleExecute (Hook)
    → invoke("execute_cypher") → 返回 GraphData
    → 去重合并节点和边 → graphStore.setGraphData()
    → GraphCanvas 重新渲染
```

### （3）创建节点

```
GraphToolbar → 选择"创建节点" → activeTool = "create_node"
    → 画布点击 → tempData 增加 isTemp 节点
    → DetailPanel 展示 → 用户填写 Label + 属性
    → handleSaveTempEntity → invoke("execute_cypher", CREATE)
    → 从 tempData 移除 → 合并到 graphData
```

---
- 上一篇：[04-error-handling.md](../02-backend/04-error-handling.md)
- 下一篇：[02-components.md](./02-components.md)
- 返回索引：[docs/README.md](../../README.md)
