# 三、配置参考

> **对应代码**：`package.json`（atlasConfig 字段）、`src-tauri/Cargo.toml`（features）、`scripts/tauri-runner.js`
> **维护提示**：新增配置项时同步更新本文档。

## 1、构建时配置

### （1）数据库引擎特性开关

在 `package.json` 的 `atlasConfig.features` 数组中指定要编译的数据库引擎：

```json
{
  "atlasConfig": {
    "features": ["neo4j", "lbug"]
  }
}
```

可选值：

| 特性 | 说明 | 默认 |
|------|------|------|
| `neo4j` | 启用 Neo4j 远程驱动 | 是 |
| `lbug` | 启用 Ladybug 本地嵌入式驱动 | 是 |
| `kuzu` | 启用 Kuzu 本地嵌入式驱动 | 否 |

### （2）特性组合规则

| 组合 | 是否支持 | 说明 |
|------|---------|------|
| `neo4j` | 支持 | 仅远程 Neo4j |
| `lbug` | 支持 | 仅本地 Ladybug |
| `kuzu` | 支持 | 仅本地 Kuzu |
| `neo4j + lbug` | 支持（默认） | 远程 + 本地 Ladybug |
| `neo4j + kuzu` | 支持 | 远程 + 本地 Kuzu |
| `lbug + kuzu` | **不支持** | 符号冲突，编译时拦截 |
| `neo4j + lbug + kuzu` | **不支持** | 同上 |

### （3）特性传递机制

`scripts/tauri-runner.js` 负责读取 `atlasConfig.features` 并转换为 Cargo 特性参数：

```javascript
// tauri-runner.js 核心逻辑
const features = pkg.atlasConfig.features;
tauriArgs.push('--features', features.join(','));
tauriArgs.push('--');           // 分隔符
tauriArgs.push('--no-default-features');  // 禁用 Cargo.toml 中的 default features
```

这确保了 `package.json` 中的配置与 `Cargo.toml` 中的 `[features]` 定义正确对应：

```toml
# src-tauri/Cargo.toml
[features]
default = ["neo4j", "lbug"]
neo4j = ["dep:neo4rs"]
lbug = ["dep:lbug"]
kuzu = ["dep:kuzu"]
```

## 2、运行时配置

### （1）Neo4j 连接参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| URI | string | `neo4j://localhost:7687` | Bolt 协议地址 |
| 用户名 | string | `neo4j` | 数据库用户名 |
| 密码 | string | （空） | 数据库密码 |
| 数据库名 | string | `neo4j` | 目标数据库名称 |

> **注意**：URI 支持 `bolt://`、`neo4j://`、`neo4j+s://` 等协议前缀。

### （2）Ladybug 连接参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| 数据库路径 | string | `./data/db/graph.lbug` | 本地数据库文件路径 |
| 只读模式 | boolean | `false` | 是否以只读模式打开 |

### （3）Kuzu 连接参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| 数据库路径 | string | `./data/db/graph.kuzu` | 本地数据库目录路径 |
| 只读模式 | boolean | `false` | 是否以只读模式打开 |

## 3、前端配置

### （1）Vite 开发服务器

```typescript
// vite.config.ts
server: {
  port: 1420,        // 固定端口（Tauri 要求）
  strictPort: true,  // 端口占用时直接失败
  host: host || false,  // TAURI_DEV_HOST 环境变量
  hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
  watch: { ignored: ["**/src-tauri/**"] }  // 忽略 Rust 代码变更
}
```

### （2）TypeScript 严格模式

项目启用了以下严格检查：

| 选项 | 说明 |
|------|------|
| `strict` | 启用所有严格类型检查 |
| `noUnusedLocals` | 禁止未使用的局部变量 |
| `noUnusedParameters` | 禁止未使用的函数参数 |
| `noFallthroughCasesInSwitch` | 禁止 switch 穿透 |

## 4、CSS 变量主题配置

主题通过 `App.css` 中的 CSS 变量定义，支持浅色（`:root`）和深色（`[data-theme="dark"]`）两套。主要变量分类：

| 分类 | 变量前缀 | 示例 |
|------|---------|------|
| 背景 | `--bg-*` | `--bg-primary`、`--bg-card`、`--bg-workspace` |
| 文字 | `--text-*` | `--text-primary`、`--text-heading`、`--text-muted` |
| 边框 | `--border*` | `--border`、`--border-light` |
| 强调色 | `--accent*` | `--accent`、`--accent-hover`、`--accent-bg` |
| 导航 | `--nav-*` | `--nav-bg`、`--nav-text` |
| 状态 | `--success-*` / `--error-*` | 连接成功/失败提示 |
| 阴影 | `--shadow-*` | `--shadow-sm`、`--shadow-md`、`--shadow-lg` |

详见 [05-theme-system.md](../04-modules/03-frontend/05-theme-system.md)。

---
- 上一篇：[02-run-and-deploy.md](./02-run-and-deploy.md)
- 下一篇：[01-overview.md](../03-database-engines/01-overview.md)
- 返回索引：[docs/README.md](../README.md)
