# 一、模块总览

> **对应代码**：`src/`、`src-tauri/src/`
> **维护提示**：新增顶层模块时同步更新本文档。

## 1、模块划分

AtlasGraph 的代码按前后端分为两大模块群：

```
AtlasGraph/
├── src/                          # 前端模块
│   ├── App.tsx                   # 根组件（CRUD 逻辑、图数据合并）
│   ├── App.css                   # 全局样式 + CSS 变量主题
│   ├── main.tsx                  # React 入口
│   ├── components/               # UI 组件
│   │   ├── engines/              # 数据库引擎连接表单
│   │   ├── ConnectView.tsx       # 连接面板
│   │   ├── Header.tsx            # 顶部状态栏
│   │   ├── Sidebar.tsx           # 侧边栏导航
│   │   ├── QueryEditor.tsx       # Cypher 查询编辑器
│   │   ├── ResultPanel.tsx       # 三视图切换容器
│   │   ├── GraphCanvas.tsx       # @neo4j-nvl 图谱画布
│   │   ├── GraphToolbar.tsx      # 画布工具栏
│   │   ├── DetailPanel.tsx       # 属性检查器面板
│   │   ├── ContextMenu.tsx       # 右键上下文菜单
│   │   ├── HistoryView.tsx       # 查询历史面板
│   │   └── ThemeView.tsx         # 主题切换面板
│   ├── store/                    # Zustand 状态管理
│   │   ├── dbStore.ts            # 数据库连接状态
│   │   ├── graphStore.ts         # 图谱数据状态
│   │   └── uiStore.ts            # UI 状态
│   ├── hooks/                    # 业务 Hook
│   │   └── useDatabaseActions.ts # 连接/查询/切换封装
│   ├── utils/                    # 工具函数
│   │   └── dbUtils.ts            # Cypher 转义、ID 解析、错误翻译
│   └── types/                    # TypeScript 类型定义
│       └── index.ts              # 共享接口
│
├── src-tauri/src/                # 后端模块
│   ├── main.rs                   # 应用入口
│   ├── lib.rs                    # Tauri 命令注册
│   └── database/                 # 数据库抽象层
│       ├── mod.rs                # Facade 门面 + 共享类型
│       ├── error.rs              # 统一错误类型
│       ├── neo4j.rs              # Neo4j 驱动
│       ├── lbug.rs               # Ladybug 驱动
│       └── kuzu.rs               # Kuzu 驱动
```

## 2、模块职责矩阵

| 模块 | 职责 | 关键文件 |
|------|------|---------|
| 根组件 | CRUD 逻辑编排、图数据合并、事件分发 | `App.tsx` |
| 连接面板 | 引擎选择、参数输入、连接/断开操作 | `ConnectView.tsx` + `engines/` |
| 查询编辑器 | Cypher 输入、快捷键执行 | `QueryEditor.tsx` |
| 图谱画布 | @neo4j-nvl 渲染、缩放、搜索、导出 | `GraphCanvas.tsx` |
| 结果面板 | Graph/Table/RAW 三视图切换 | `ResultPanel.tsx` |
| 属性检查器 | 节点/关系属性增删改查 | `DetailPanel.tsx` |
| 右键菜单 | 节点/关系/画布的上下文操作 | `ContextMenu.tsx` |
| 工具栏 | 指针/创建节点/创建关系模式切换 | `GraphToolbar.tsx` |
| 状态管理 | 连接参数、图数据、UI 状态的全局存储 | `store/*.ts` |
| 业务 Hook | 连接、查询、数据库切换的封装逻辑 | `useDatabaseActions.ts` |
| 工具函数 | Cypher 字面量转义、ID 解析、错误友好化 | `dbUtils.ts` |
| Tauri 命令 | 前后端 IPC 接口注册 | `lib.rs` |
| 数据库门面 | 请求分派、连接池管理、通用工具函数 | `database/mod.rs` |
| 引擎驱动 | 各数据库的具体连接/查询/统计实现 | `database/{neo4j,lbug,kuzu}.rs` |
| 错误处理 | 统一错误枚举与序列化 | `database/error.rs` |

## 3、模块间依赖关系

```
前端依赖链：
App.tsx → ConnectView → useDatabaseActions → invoke() → 后端
App.tsx → ResultPanel → GraphCanvas (@neo4j-nvl)
App.tsx → DetailPanel → useDatabaseActions → invoke()
store/* → 被所有组件通过 Hook 消费

后端依赖链：
lib.rs → database/mod.rs → database/{neo4j,lbug,kuzu}.rs
database/mod.rs → database/error.rs
database/{neo4j,lbug,kuzu}.rs → 外部 crate (neo4rs/lbug/kuzu)
```

## 4、数据流向

```
用户操作 → 组件事件处理 → Hook 调用 → invoke("command")
    → Tauri IPC → lib.rs → database/mod.rs → 引擎驱动
    → 返回 GraphData → invoke 回调 → graphStore 更新
    → React 重渲染 → GraphCanvas 更新
```

---
- 上一篇：[04-kuzu.md](../03-database-engines/04-kuzu.md)
- 下一篇：[01-overview.md](./02-backend/01-overview.md)
- 返回索引：[docs/README.md](../README.md)
