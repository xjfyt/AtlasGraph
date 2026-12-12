# 一、前端总览

> **对应代码**：`src/`
> **维护提示**：新增前端顶层模块时同步更新本文档。

## 1、目录结构

```text
src/
├── App.tsx                 # 根组件（页面组合、图谱草稿叠加、主题）
├── App.css                 # 全局样式 + CSS 变量主题（浅色/深色）
├── main.tsx                # React 入口（StrictMode）
├── vite-env.d.ts           # Vite 类型声明
│
├── components/             # UI 组件
│   ├── engines/            # 数据库引擎连接表单
│   │   ├── types.ts        # EngineFormProps 接口定义
│   │   ├── Neo4jForm.tsx   # Neo4j 连接表单
│   │   ├── LbugForm.tsx    # Ladybug 连接表单（含只读 + 文件选择）
│   │   └── KuzuForm.tsx    # Kuzu 连接表单（含只读 + 文件选择）
│   ├── ConnectView.tsx     # 连接面板（引擎切换 + 参数 + 状态）
│   ├── Header.tsx          # 顶部状态栏（实例/数据库/用户/引擎）
│   ├── Sidebar.tsx         # 侧边栏（导航 + 可拖拽宽度调整）
│   ├── QueryEditor.tsx     # Cypher 编辑器或只读模板按钮
│   ├── SchemaView.tsx      # 概览与样本查询
│   ├── ResultPanel.tsx     # 三视图切换容器（Graph/Table/RAW）
│   ├── GraphCanvas.tsx     # Cytoscape.js 图谱画布
│   ├── graphElements.ts    # 画布元素和标识符映射
│   ├── ResultTable.tsx     # 结果行、分页与单元格交互
│   ├── resultData.ts       # 结果表格与 CSV 转换
│   ├── saveResult.ts       # 浏览器下载和桌面文件保存
│   ├── GraphToolbar.tsx    # 画布浮动工具栏（指针/创建节点/创建关系）
│   ├── DetailPanel.tsx     # 属性检查器面板（查看/编辑/新增属性）
│   ├── ContextMenu.tsx     # 右键上下文菜单（节点/关系/画布三态）
│   ├── HistoryView.tsx     # 查询历史面板（仅桌面持久化）
│   ├── ThemeView.tsx       # 主题切换面板（浅色/深色/跟随系统）
│   └── icons.tsx           # SVG 图标组件
│
├── store/                  # Zustand 状态管理
│   ├── dbStore.ts          # 数据库连接状态（按引擎独立维护）
│   ├── graphStore.ts       # 图谱数据 + 临时数据 + 加载/错误/历史
│   └── uiStore.ts          # UI 状态（主题/侧边栏/Tab/详情/菜单/工具）
│
├── hooks/                  # 业务 Hook
│   ├── useCanvasActions.ts # 画布编辑、隐藏、搜索、展开
│   └── useDatabaseActions.ts  # 连接/查询/切换/Schema 获取封装
│
├── utils/                  # 工具函数
│   ├── database.ts         # IPC/HTTP 适配、图数据合并
│   ├── colors.ts           # 图例和节点颜色
│   ├── cypher.ts           # 引擎 ID 定位和示例查询
│   └── dbUtils.ts          # Cypher 转义、属性值解析与错误翻译
│
└── types/                  # TypeScript 类型
    └── index.ts            # DetailInfo / HistoryItem / ThemeMode / ContextMenuState
```

## 2、技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | 19 | UI 框架（StrictMode） |
| TypeScript | 5.8 | 类型安全（strict 模式） |
| Vite | 7 | 构建工具 + HMR 开发服务器 |
| Tailwind CSS | 4.2 | 原子化 CSS（@tailwindcss/vite 插件） |
| Zustand | 5.0 | 轻量级状态管理（3 个 store） |
| Cytoscape.js | 3.33 | 图谱可视化渲染 |
| lucide-react | 1.8 | 图标库 |
| clsx + tailwind-merge | 2.1 / 3.5 | 条件类名 + 合并 |

## 3、组件层次

```text
App
├── Sidebar
│   ├── 导航按钮（数据库/历史/主题）
│   └── 内容区域
│       ├── ConnectView（数据库导航时）
│       │   └── Neo4jForm / LbugForm / KuzuForm
│       ├── SchemaView（图谱概览）
│       ├── HistoryView（历史导航时）
│       └── ThemeView（主题导航时）
│
└── main（工作区）
    ├── Header（顶部状态栏）
    ├── QueryEditor（查询编辑器 / 只读模板）
    └── ResultPanel（结果面板）
        ├── GraphCanvas + GraphToolbar + ContextMenu（Graph 视图）
        ├── ResultTable（Table 视图）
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

### （1）启动与连接

`initialize()` 获取桌面引擎或 Web 配置。`viewer` 自动连接，`login` 等待用户登录。`handleConnect()` 成功后，对已有数据库并行请求概览和关系样本。关系为空时再请求节点。桌面 Neo4j 才会额外列举可选数据库。

### （2）执行查询

`QueryEditor` 或 `SchemaView` 把用户输入交给 `handleExecute()`。`queryDatabase()` 负责提交 Cypher 或模板，`mergeGraph()` 提取画布数据。纯标量结果自动打开 Table。查询失败时错误区域显示原因，原有图谱保留。

### （3）创建节点

`GraphToolbar` 将工具切换为 `create_node`。用户单击画布空白位置时，`useCanvasActions` 在 `tempData` 中添加临时节点。`DetailPanel` 检查初始属性是否为 JSON 对象，保存后用数据库返回的实体替换临时数据。完整编辑流程见[组件详解](./02-components.md)。

---
- 上一篇：[04-error-handling.md](../02-backend/04-error-handling.md)
- 下一篇：[02-components.md](./02-components.md)
- 返回索引：[docs/README.md](../../README.md)
