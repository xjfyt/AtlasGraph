# AtlasGraph 旧版 Wiki

> **对应代码**　正文介绍早期桌面版，文内源码链接指向仓库中的现行文件，具体实现可能已有变化。
>
> **维护提示**　保留这 29 篇文章供查阅旧设计。功能、配置和操作步骤请以[现行文档](../README.md)为准。

## 1、选择阅读入口

- **首次运行桌面端**　从[环境准备与编译](../02-getting-started/01-build.md)开始，再看[运行与部署](../02-getting-started/02-run-and-deploy.md)。
- **接入图数据库**　先看[引擎对比](../03-database-engines/01-overview.md)。分享截图或排障日志前，请遮挡账号、密码与内部地址。
- **用浏览器共享图谱**　见[Docker 部署与访问模式](../07-user-guide/02-web.md)，旧版 Wiki 未覆盖 Web 服务。
- **维护图谱画布**　旧文使用 NVL，当前实现见 [Cytoscape.js 画布](../04-modules/03-frontend/04-graph-canvas.md)。
- **追溯旧版设计**　下表第二列链接到历史文章，第三列链接到对应的现行文档。

## 2、旧版文章与现行文档对照

| 主题 | 旧版归档 | 现行文档 |
|------|----------|----------|
| 项目与入门 | [项目概述](./content/项目概述/项目概述.md) | [项目介绍](../01-overview/01-introduction.md) |
|  | [项目介绍与定位](./content/项目概述/项目介绍与定位.md) | [项目介绍](../01-overview/01-introduction.md) |
|  | [核心功能特性](./content/项目概述/核心功能特性.md) | [项目介绍与核心能力](../01-overview/01-introduction.md) |
|  | [技术栈与架构概览](./content/项目概述/技术栈与架构概览.md) | [技术栈](../01-overview/03-tech-stack.md) |
|  | [快速开始](./content/快速开始.md) | [环境准备与编译](../02-getting-started/01-build.md) |
| 架构设计 | [架构设计](./content/架构设计/架构设计.md) | [整体架构](../01-overview/02-architecture.md) |
|  | [整体架构概览](./content/架构设计/整体架构概览.md) | [整体架构](../01-overview/02-architecture.md) |
|  | [模块关系与依赖](./content/架构设计/模块关系与依赖.md) | [模块总览](../04-modules/01-overview.md) |
|  | [设计模式与架构原则](./content/架构设计/设计模式与架构原则.md) | [数据库门面层](../04-modules/02-backend/02-database-facade.md) |
| 数据库引擎 | [数据库引擎](./content/数据库引擎/数据库引擎.md) | [数据库引擎总览](../03-database-engines/01-overview.md) |
|  | [Neo4j 集成](./content/数据库引擎/Neo4j集成.md) | [Neo4j 远程驱动](../03-database-engines/02-neo4j.md) |
|  | [Ladybug 集成](./content/数据库引擎/Ladybug集成.md) | [Ladybug 嵌入式驱动](../03-database-engines/03-ladybug.md) |
|  | [Kuzu 集成](./content/数据库引擎/Kuzu集成.md) | [Kuzu 嵌入式驱动](../03-database-engines/04-kuzu.md) |
| 后端架构 | [后端架构](./content/后端架构/后端架构.md) | [后端总览](../04-modules/02-backend/01-overview.md) |
|  | [数据库抽象层](./content/后端架构/数据库抽象层.md) | [数据库门面层](../04-modules/02-backend/02-database-facade.md) |
|  | [Tauri 命令接口](./content/后端架构/Tauri命令接口.md) | [Tauri 命令](../04-modules/02-backend/03-tauri-commands.md) |
|  | [错误处理机制](./content/后端架构/错误处理机制.md) | [错误处理](../04-modules/02-backend/04-error-handling.md) |
| 前端架构 | [前端架构](./content/前端架构/前端架构.md) | [前端总览](../04-modules/03-frontend/01-overview.md) |
|  | [组件架构](./content/前端架构/组件架构.md) | [组件详解](../04-modules/03-frontend/02-components.md) |
|  | [状态管理](./content/前端架构/状态管理.md) | [状态管理](../04-modules/03-frontend/03-state-management.md) |
|  | [图形画布](./content/前端架构/图形画布.md) | [图谱画布](../04-modules/03-frontend/04-graph-canvas.md) |
|  | [主题系统](./content/前端架构/主题系统.md) | [主题系统](../04-modules/03-frontend/05-theme-system.md) |
| 构建、开发与配置 | [构建系统](./content/构建系统/构建系统.md) | [构建系统总览](../04-modules/04-build-system/01-overview.md) |
|  | [特性标志](./content/构建系统/特性标志.md) | [条件编译](../04-modules/04-build-system/02-feature-flags.md) |
|  | [开发指南](./content/开发指南/开发指南.md) | [编码规范](../05-maintenance/01-coding-standards.md) |
|  | [代码规范](./content/开发指南/代码规范.md) | [编码规范](../05-maintenance/01-coding-standards.md) |
|  | [调试与故障排除](./content/开发指南/调试与故障排除.md) | [常见问题与解决方案](../05-maintenance/02-troubleshooting.md) |
|  | [附录](./content/附录/附录.md) | [配置参考](../02-getting-started/03-configuration.md) |
|  | [配置参考](./content/附录/配置参考.md) | [配置参考](../02-getting-started/03-configuration.md) |

---

[返回现行文档索引](../README.md) · [阅读旧版项目概述](./content/项目概述/项目概述.md)
