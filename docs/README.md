# AtlasGraph 文档索引

> **项目**：AtlasGraph v0.1.7 — 跨平台知识图谱可视化、管理与编辑桌面工具
> **许可**：MIT License
> **维护提示**：文档与代码同步更新，修改功能时请同步修订对应文档。

---

## 一、导航表

| 章节 | 文件 | 说明 |
|------|------|------|
| **概述** | `01-overview/` | 项目介绍、整体架构、技术栈 |
| | [01-introduction.md](./01-overview/01-introduction.md) | 项目定位与核心能力 |
| | [02-architecture.md](./01-overview/02-architecture.md) | 前后端分层架构与数据流 |
| | [03-tech-stack.md](./01-overview/03-tech-stack.md) | 完整依赖清单与版本 |
| **快速开始** | `02-getting-started/` | 构建、运行与配置 |
| | [01-build.md](./02-getting-started/01-build.md) | 环境准备与编译指南 |
| | [02-run-and-deploy.md](./02-getting-started/02-run-and-deploy.md) | 开发运行与正式打包 |
| | [03-configuration.md](./02-getting-started/03-configuration.md) | 运行时与构建时配置项 |
| **数据库引擎** | `03-database-engines/` | 三大图数据库驱动详解 |
| | [01-overview.md](./03-database-engines/01-overview.md) | 引擎对比与选型指南 |
| | [02-neo4j.md](./03-database-engines/02-neo4j.md) | Neo4j 远程驱动 |
| | [03-ladybug.md](./03-database-engines/03-ladybug.md) | Ladybug 本地嵌入式驱动 |
| | [04-kuzu.md](./03-database-engines/04-kuzu.md) | Kuzu 本地嵌入式驱动 |
| **模块详解** | `04-modules/` | 各子系统深度剖析 |
| | [01-overview.md](./04-modules/01-overview.md) | 模块总览 |
| **后端** | `04-modules/02-backend/` | Rust + Tauri 后端 |
| | [01-overview.md](./04-modules/02-backend/01-overview.md) | 后端目录结构与职责 |
| | [02-database-facade.md](./04-modules/02-backend/02-database-facade.md) | Facade/Strategy 数据库抽象 |
| | [03-tauri-commands.md](./04-modules/02-backend/03-tauri-commands.md) | Tauri 命令注册与调用 |
| | [04-error-handling.md](./04-modules/02-backend/04-error-handling.md) | 错误类型与序列化 |
| **前端** | `04-modules/03-frontend/` | React + TypeScript 前端 |
| | [01-overview.md](./04-modules/03-frontend/01-overview.md) | 前端目录结构与职责 |
| | [02-components.md](./04-modules/03-frontend/02-components.md) | 组件树与交互流程 |
| | [03-state-management.md](./04-modules/03-frontend/03-state-management.md) | Zustand 状态管理 |
| | [04-graph-canvas.md](./04-modules/03-frontend/04-graph-canvas.md) | @neo4j-nvl 图谱画布 |
| | [05-theme-system.md](./04-modules/03-frontend/05-theme-system.md) | CSS 变量主题系统 |
| **构建系统** | `04-modules/04-build-system/` | 编译流水线与特性开关 |
| | [01-overview.md](./04-modules/04-build-system/01-overview.md) | 构建流程总览 |
| | [02-feature-flags.md](./04-modules/04-build-system/02-feature-flags.md) | 条件编译与 Feature Flags |
| **维护** | `05-maintenance/` | 编码规范、排障、路线图 |
| | [01-coding-standards.md](./05-maintenance/01-coding-standards.md) | 前后端编码规范 |
| | [02-troubleshooting.md](./05-maintenance/02-troubleshooting.md) | 常见问题与解决方案 |
| | [03-roadmap.md](./05-maintenance/03-roadmap.md) | 版本规划与待办事项 |
| **约定** | `06-conventions/` | 文档编写规范 |
| | [01-doc-writing-rules.md](./06-conventions/01-doc-writing-rules.md) | 文档格式与写作约定 |

---

## 二、推荐阅读路径

### 新手入门

1. [01-introduction.md](./01-overview/01-introduction.md) — 了解项目定位
2. [01-build.md](./02-getting-started/01-build.md) — 搭建开发环境
3. [02-run-and-deploy.md](./02-getting-started/02-run-and-deploy.md) — 运行开发模式
4. [01-overview.md](./03-database-engines/01-overview.md) — 选择数据库引擎

### 后端开发者

1. [02-architecture.md](./01-overview/02-architecture.md) — 理解分层架构
2. [02-database-facade.md](./04-modules/02-backend/02-database-facade.md) — 数据库抽象层
3. [03-tauri-commands.md](./04-modules/02-backend/03-tauri-commands.md) — 命令注册机制
4. [02-feature-flags.md](./04-modules/04-build-system/02-feature-flags.md) — 条件编译

### 前端开发者

1. [01-overview.md](./04-modules/03-frontend/01-overview.md) — 前端整体结构
2. [03-state-management.md](./04-modules/03-frontend/03-state-management.md) — 状态管理
3. [04-graph-canvas.md](./04-modules/03-frontend/04-graph-canvas.md) — 图谱渲染
4. [05-theme-system.md](./04-modules/03-frontend/05-theme-system.md) — 主题定制

### 运维与排障

1. [02-run-and-deploy.md](./02-getting-started/02-run-and-deploy.md) — 打包发布
2. [02-troubleshooting.md](./05-maintenance/02-troubleshooting.md) — 常见问题
3. [03-configuration.md](./02-getting-started/03-configuration.md) — 配置参考

---
- 上一篇：无（索引页）
- 下一篇：[01-introduction.md](./01-overview/01-introduction.md)
- 返回索引：[docs/README.md](./README.md)
