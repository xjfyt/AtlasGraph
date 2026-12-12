# 二、组件详解

> **对应代码**：`src/components/`
> **维护提示**：新增或重构组件时同步更新本文档。

## 1、组件清单

| 组件 | 文件 | 职责 |
|------|------|------|
| ConnectView | `ConnectView.tsx` | 桌面连接、Web 登录与只读重试 |
| Header | `Header.tsx` | 顶部状态栏：实例、数据库、用户、引擎、读写模式 |
| Sidebar | `Sidebar.tsx` | 侧边栏：导航按钮 + 可拖拽宽度 + 折叠/展开 |
| QueryEditor | `QueryEditor.tsx` | 查询编辑器或只读模板入口 |
| ResultPanel | `ResultPanel.tsx` | 结果面板：Graph/Table/RAW 三视图切换 + 全屏 |
| GraphCanvas | `GraphCanvas.tsx` | Cytoscape.js 渲染、布局、缩放、搜索和 PNG 导出 |
| SchemaView | `SchemaView.tsx` | 标签与关系类型计数、样本查询、刷新 |
| ResultTable | `ResultTable.tsx` | 表格分页、实体详情与路径展开 |
| GraphToolbar | `GraphToolbar.tsx` | 浮动工具栏：指针/创建节点/创建关系 + 可拖拽 |
| DetailPanel | `DetailPanel.tsx` | 属性检查器：查看/编辑/新增/删除属性 + 临时实体保存 |
| ContextMenu | `ContextMenu.tsx` | 右键菜单：节点/关系/画布三态菜单 |
| HistoryView | `HistoryView.tsx` | 查询历史：列表展示 + 一键回填 + 清除 |
| ThemeView | `ThemeView.tsx` | 主题切换：浅色/深色/跟随系统 |
| icons | `icons.tsx` | SVG 图标组件集合 |

## 2、ConnectView

桌面模式显示编译启用的引擎。Web 登录模式只需要 Neo4j 账号，Web 只读模式展示浏览提示或重试按钮。桌面表单按以下原则处理。

- **引擎切换**：通过 toggle-group 展示可用引擎按钮（从 `get_supported_dbs` 获取）
- **参数输入**：根据当前引擎动态渲染对应的表单组件
  - Neo4j：URI、用户名、密码、数据库名（`Neo4jForm`）
  - Ladybug：路径输入 + 文件选择对话框 + 只读复选框（`LbugForm`）
  - Kuzu：路径输入 + 文件选择对话框 + 只读复选框（`KuzuForm`）
- **连接操作**：连接/断开按钮，连接中显示加载状态
- **状态反馈**：连接成功/失败的消息横幅、读写模式提示、自动创建提示
- **数据库选择**：仅当桌面 Neo4j 列出多个可用业务库时显示下拉列表

## 3、Sidebar

侧边栏由两部分组成：

- **导航栏**（固定宽度 56px）：数据库、历史和主题导航，Web 只读模式隐藏历史按钮
- **内容面板**（可拖拽宽度 260–500px）：根据 `activeNav` 显示对应内容

关键特性：
- 拖拽右边缘调整宽度（`handleResizeStart` + mousemove/mouseup）
- 折叠/展开动画（`transition-[width] duration-200`）
- 折叠时显示展开按钮

## 4、QueryEditor 与 SchemaView

桌面与 Web 登录模式支持多行 Cypher。`Ctrl+Enter` 或 `⌘+Enter` 执行当前内容。尚未连接、正在执行或输入为空时禁止执行。只读浏览提供“关系网络”“实体列表”“标签统计”三个入口，服务端限制可以执行的查询。

`SchemaView` 中的数字是当前数据库统计值。点击“所有实体”“所有关系”或具体分类，默认取最多 25 行样本。刷新按钮只重新统计，不会替换当前画布。

## 5、ResultPanel 与 ResultTable

- Graph 展示节点与关系。只读连接隐藏创建工具和写操作，仍可缩放、搜索、隐藏和展开。
- Table 每页显示 100 行。点击节点或关系单元格可打开详情，路径单元格可展开。没有真实结果列的手工合并图会生成“对象、类型、属性”表格。
- RAW 以 JSON 展示当前 `graphData`。CSV 导出全部已加载表格行，JSON 保存当前结果，PNG 由画布生成。

底部状态栏显示加载状态、可用的查询行数、实体和关系数量、耗时与截断提示。全屏操作使用浏览器 Fullscreen API。

## 6、GraphToolbar

浮动工具栏，支持三种工具模式：

| 工具 | 图标 | 功能 |
|------|------|------|
| `pointer` | MousePointer2 | 默认选择/拖拽模式 |
| `create_node` | PlusSquare | 点击画布创建临时节点 |
| `create_edge` | MoveRight | 依次点击两个节点创建临时关系 |

关键特性：
- 可拖拽定位（`handlePointerDown` + pointermove/pointerup）
- 自适应方向：靠近上下边界时水平排列，靠近左右边界时垂直排列
- 活跃工具高亮显示

## 7、ContextMenu 与 DetailPanel

| 目标 | 可执行的浏览操作 | 编辑连接可用的数据库操作 |
|------|--------------------|--------------------------|
| 节点 | 展开选中节点、隐藏节点、隐藏关联关系 | 确认后删除节点及与其相连的全部关系 |
| 关系 | 展开两端邻居、隐藏关系 | 确认后删除指定关系 |
| 画布 | 清空当前画布，包括未保存的草稿 | 添加新节点，填写并保存后才写入 |

详情面板展示内部 ID、节点标签或关系端点，以及属性。`_labels` 为保留字段。创建时属性必须是 JSON 对象。修改时 `parseUserValue` 解析布尔值、数字、空值、带双引号的 JSON 字符串和数组。若需要保留文本 `true`，在编辑框中输入 `"true"`。数据库实际接受的值仍由引擎、字段类型和权限决定。

## 8、EngineFormProps

所有引擎表单共享的属性接口：

```typescript
// src/components/engines/types.ts
export interface EngineFormProps {
    uri?: string;           setUri?: (v: string) => void;
    user?: string;          setUser?: (v: string) => void;
    password?: string;      setPassword?: (v: string) => void;
    lbugPath?: string;      setLbugPath?: (v: string) => void;
    kuzuPath?: string;      setKuzuPath?: (v: string) => void;
    openReadOnly?: boolean; setOpenReadOnly?: (v: boolean) => void;
    selectedDb?: string;    setSelectedDb?: (v: string) => void;
}
```

---
- 上一篇：[01-overview.md](./01-overview.md)
- 下一篇：[03-state-management.md](./03-state-management.md)
- 返回索引：[docs/README.md](../../README.md)
