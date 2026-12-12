# 一、文档编写规范

> **对应代码**：无（纯文档约定）
> **维护提示**：文档格式约定变更时同步更新本文档。

## 1、目录结构规范

```
docs/
├── README.md                    # 索引页（导航表 + 推荐阅读路径）
├── 01-overview/                 # 概述
│   ├── 01-introduction.md       # 项目介绍
│   ├── 02-architecture.md       # 整体架构
│   └── 03-tech-stack.md         # 技术栈
├── 02-getting-started/          # 快速开始
│   ├── 01-build.md              # 环境准备与编译
│   ├── 02-run-and-deploy.md     # 运行与部署
│   └── 03-configuration.md      # 配置参考
├── 03-database-engines/         # 数据库引擎
│   ├── 01-overview.md           # 引擎总览
│   ├── 02-neo4j.md              # Neo4j
│   ├── 03-ladybug.md            # Ladybug
│   └── 04-kuzu.md               # Kuzu
├── 04-modules/                  # 模块详解
│   ├── 01-overview.md           # 模块总览
│   ├── 02-backend/              # 后端模块
│   ├── 03-frontend/             # 前端模块
│   └── 04-build-system/         # 构建系统
├── 05-maintenance/              # 维护
│   ├── 01-coding-standards.md   # 编码规范
│   ├── 02-troubleshooting.md    # 常见问题
│   └── 03-roadmap.md            # 路线图
└── 06-conventions/              # 约定
    └── 01-doc-writing-rules.md  # 文档编写规范
```

### （1）命名规则

- 目录：`{序号}-{英文短横线分隔名}`，如 `01-overview`、`02-backend`
- 文件：`{序号}-{英文短横线分隔名}.md`，如 `01-introduction.md`
- 序号：两位数字，从 `01` 开始

### （2）层级限制

最多三层目录：`docs/{章节}/{子章节}/{文件}.md`

## 2、文件格式规范

### （1）文件头（强制）

每个文档文件必须以 blockquote 形式的文件头开始：

```markdown
> **对应代码**：`src-tauri/src/database/mod.rs`
> **维护提示**：修改数据库抽象层时同步更新本文档。
```

- **对应代码**：列出本文档对应的主要源文件路径
- **维护提示**：说明何时需要更新本文档

### （2）标题层级

| 层级 | 语法 | 格式 | 示例 |
|------|------|------|------|
| H1 | `#` | `一、中文标题` | `# 一、项目介绍` |
| H2 | `##` | `1、中文标题` | `## 1、项目定位` |
| H3 | `###` | `（1）中文标题` | `### （1）核心能力` |
| H4 | `####` | `① 中文标题` | `① Node.js` |

### （3）文件尾（强制）

每个文档文件必须以导航链接结束：

```markdown
---
- 上一篇：[xx.md](./xx.md)
- 下一篇：[yy.md](./yy.md)
- 返回索引：[docs/README.md](../README.md)
```

## 3、内容规范

### （1）语言

- 正文使用中文
- 代码块使用英文
- 专有名词保持英文（如 Neo4j、Cypher、Tauri、Zustand）

### （2）代码块

使用语言标记的 fenced code block：

````markdown
```rust
pub async fn connect(state: &AppState, req: &ConnectRequest) -> Result<ConnectResponse, AppError> {
    // ...
}
```
````

常用语言标记：`rust`、`typescript`、`javascript`、`json`、`toml`、`bash`、`css`、`text`

### （3）表格

使用 Markdown 表格展示结构化信息：

```markdown
| 列1 | 列2 | 列3 |
|-----|-----|-----|
| 值1 | 值2 | 值3 |
```

适用场景：API 清单、配置项、对比表、枚举值。

### （4）ASCII 图

使用 ASCII art 绘制架构图、流程图：

```markdown
```
+----------+     +----------+
| Frontend | --> | Backend  |
+----------+     +----------+
```
```

### （5）提示框

使用 blockquote 模拟提示框：

```markdown
> **注意**：Kuzu 与 Ladybug 不能在同一二进制中共存。

> **提示**：首次编译耗时较长，请耐心等待。
```

## 4、索引页规范

`docs/README.md` 作为索引页，必须包含：

1. **导航表**：所有文档的链接和简要说明
2. **推荐阅读路径**：按角色（新手、后端开发者、前端开发者、运维）分组

## 5、文档更新流程

1. 修改代码时，检查是否有文档需要同步更新
2. 更新文档时，保持格式规范一致
3. 新增功能时，创建对应文档并更新索引页
4. 删除功能时，移除或标记对应文档为废弃

## 6、文档审查清单

- [ ] 文件头包含 `对应代码` 和 `维护提示`
- [ ] 标题层级符合 `一、` → `1、` → `（1）` → `①` 规范
- [ ] 文件尾包含上一篇/下一篇/返回索引链接
- [ ] 代码块有语言标记
- [ ] 表格对齐
- [ ] 链接可访问
- [ ] 无拼写错误

---
- 上一篇：[03-roadmap.md](../05-maintenance/03-roadmap.md)
- 下一篇：[操作手册](../07-user-guide/01-manual.md)
- 返回索引：[docs/README.md](../README.md)
