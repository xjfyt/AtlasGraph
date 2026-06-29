# 二、组件详解

> **对应代码**：`src/components/`
> **维护提示**：新增或重构组件时同步更新本文档。

## 1、组件清单

| 组件 | 文件 | 职责 |
|------|------|------|
| ConnectView | `ConnectView.tsx` | 连接面板：引擎切换、参数输入、连接/断开 |
| Header | `Header.tsx` | 顶部状态栏：实例、数据库、用户、引擎、读写模式 |
| Sidebar | `Sidebar.tsx` | 侧边栏：导航按钮 + 可拖拽宽度 + 折叠/展开 |
| QueryEditor | `QueryEditor.tsx` | Cypher 查询编辑器：文本输入 + Ctrl+Enter 执行 |
| ResultPanel | `ResultPanel.tsx` | 结果面板：Graph/Table/RAW 三视图切换 + 全屏 |
| GraphCanvas | `GraphCanvas.tsx` | 图谱画布：@neo4j-nvl 渲染 + 缩放 + 搜索 + 导出 |
| GraphToolbar | `GraphToolbar.tsx` | 浮动工具栏：指针/创建节点/创建关系 + 可拖拽 |
| DetailPanel | `DetailPanel.tsx` | 属性检查器：查看/编辑/新增/删除属性 + 临时实体保存 |
| ContextMenu | `ContextMenu.tsx` | 右键菜单：节点/关系/画布三态菜单 |
| HistoryView | `HistoryView.tsx` | 查询历史：列表展示 + 一键回填 + 清除 |
| ThemeView | `ThemeView.tsx` | 主题切换：浅色/深色/跟随系统 |
| icons | `icons.tsx` | SVG 图标组件集合 |

## 2、ConnectView

连接面板是应用的核心入口之一，负责：

- **引擎切换**：通过 toggle-group 展示可用引擎按钮（从 `get_supported_dbs` 获取）
- **参数输入**：根据当前引擎动态渲染对应的表单组件
  - Neo4j：URI、用户名、密码、数据库名（`Neo4jForm`）
  - Ladybug：路径输入 + 文件选择对话框 + 只读复选框（`LbugForm`）
  - Kuzu：路径输入 + 目录选择对话框 + 只读复选框（`KuzuForm`）
- **连接操作**：连接/断开按钮，连接中显示加载状态
- **状态反馈**：连接成功/失败的消息横幅、读写模式提示、自动创建提示
- **数据库选择**：连接成功后显示数据库下拉列表（仅 Neo4j 支持多数据库）

## 3、Sidebar

侧边栏由两部分组成：

- **导航栏**（固定宽度 56px）：数据库/历史/主题三个导航按钮 + 应用图标
- **内容面板**（可拖拽宽度 220~500px）：根据 `activeNav` 显示对应内容

关键特性：
- 拖拽右边缘调整宽度（`handleResizeStart` + mousemove/mouseup）
- 折叠/展开动画（`transition-[width] duration-200`）
- 折叠时显示展开按钮

## 4、QueryEditor

Cypher 查询编辑器：

- **textarea 输入**：等宽字体，72px 高度，支持多行
- **引擎标签**：左侧显示当前引擎名（Neo4j 显示数据库名）
- **执行按钮**：右下角蓝色按钮，加载中显示 spinner
- **快捷键**：`Ctrl+Enter`（Windows/Linux）或 `Cmd+Enter`（macOS）执行查询

## 5、ResultPanel

结果面板容器，管理三种视图的切换：

- **Graph 视图**：`GraphCanvas` + `GraphToolbar` + `ContextMenu` + 绘制边提示
- **Table 视图**：数据表格，显示 ID、类型、标签/关系、属性摘要
- **RAW 视图**：JSON 格式的原始 `graphData` 输出

底部状态栏显示执行时间和记录总数。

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

## 7、ContextMenu

右键上下文菜单，根据点击目标类型显示不同菜单项：

### （1）节点菜单

| 菜单项 | 功能 |
|--------|------|
| 展开选中节点 | 查询邻居节点并合并到画布 |
| 隐藏选中节点 | 从画布移除（不删数据库） |
| 取消固定 | 释放节点位置锁定 |
| 显示所有关系 | 查询该节点的所有关系 |
| 隐藏关联关系 | 从画布移除关联的边 |
| 删除节点 | 从数据库中 DETACH DELETE |

### （2）关系菜单

| 菜单项 | 功能 |
|--------|------|
| 隐藏选中关系 | 从画布移除 |
| 显示所有关系 | 查询端点的所有关系 |
| 撤销连接 | 从画布移除 |
| 删除关系 | 从数据库中 DELETE |

### （3）画布菜单

| 菜单项 | 功能 |
|--------|------|
| 添加新节点 | 激活创建节点工具 |
| 清空当前画布 | 清除所有图数据和临时数据 |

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
