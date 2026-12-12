# 三、配置参考

> **对应代码**：`package.json`（atlasConfig 字段）、`src-tauri/Cargo.toml`（features）、`scripts/tauri-runner.js`、`web/server.mjs`、`.env.example`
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

## 2、桌面端连接参数

### （1）Neo4j 连接参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| URI | string | `bolt://localhost:7687` | Bolt 协议地址 |
| 用户名 | string | `neo4j` | 数据库用户名 |
| 密码 | string | （空） | 数据库密码 |
| 数据库名 | string | `neo4j` | 目标数据库名称 |

桌面端默认密码为空。请使用数据库的实际 Bolt 端口和业务库名称。账号的读写权限由 Neo4j 管理。

### （2）Ladybug 连接参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| 数据库路径 | string | `./data/db/graph.lbug` | 本地数据库文件路径 |
| 只读模式 | boolean | `false` | 是否以只读模式打开 |

### （3）Kuzu 连接参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| 数据库路径 | string | `./data/db/graph.kuzu` | 本地数据库路径 |
| 只读模式 | boolean | `false` | 是否以只读模式打开 |

本地库只有在读写模式且路径不存在时才尝试创建。只读模式要求路径已经存在。相对路径从应用进程的工作目录解析，建议在正式使用时指定绝对路径。

## 3、Web 服务与 Docker Compose

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `ATLAS_MODE` | `viewer` | `viewer` 为匿名只读模板浏览，`login` 由使用者提供 Neo4j 账号 |
| `NEO4J_URI` | Node 本机为 `bolt://127.0.0.1:7687` | `compose.yaml` 默认使用 `bolt://neo4j:7687`。接入已有库时请替换为容器可达的地址 |
| `NEO4J_DATABASE` | `neo4j` | 当前实例的目标库 |
| `NEO4J_USER` | `neo4j` | 只读浏览模式使用的服务端账号 |
| `NEO4J_PASSWORD` | 无 | `viewer` 必填，`login` 不使用这个值。生产环境只授予共享账号必要的读权限 |
| `ATLAS_MAX_ROWS` | `1000` | 每次查询的返回行数上限，允许 1 到 10000。模板默认请求 25 行 |
| `ATLAS_TIMEOUT_MS` | `15000` | 数据库事务超时，允许 1 到 120000 毫秒 |
| `HOST` / `PORT` | `127.0.0.1` / `8080` | 直接运行 Node.js 时使用，容器内监听 `0.0.0.0:8080` |
| `ATLAS_BIND` / `ATLAS_PORT` | `127.0.0.1` / `18080` | Compose 发布 Web 服务时使用的宿主机地址和端口 |
| `DEMO_PASSWORD` | 无 | 仅演示编排使用，为演示 Neo4j 初始化设置密码 |
| `DEMO_BOLT_PORT` | `17687` | 演示 Neo4j 绑定在宿主机回环地址的端口，供本机桌面端连接 |

Web 服务限制请求体为 128 KiB，查询行序列化后合计上限为 4 MiB。触发返回上限时，响应带有 `truncated: true`。这些限制控制传输量，写查询仍可能影响更多记录。仅在受控环境开放 `login`，结合数据库授权和 HTTPS 使用。详情见 [Web 部署手册](../07-user-guide/02-web.md)。

## 4、前端配置

### （1）Vite 开发服务器

```typescript
// vite.config.ts
server: {
  proxy: { "/api": "http://127.0.0.1:8080" },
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

## 5、CSS 变量主题配置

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
