# 一、构建系统总览

> **对应代码**：`scripts/tauri-runner.js`、`package.json`（scripts + atlasConfig）、`src-tauri/Cargo.toml`、`Dockerfile`、`web/package.json`
> **维护提示**：修改构建流程或新增脚本时同步更新本文档。

## 1、构建流程

桌面应用使用下列流程。开发命令启动 Vite 和桌面窗口，生产构建生成原生安装包。

```text
npm run app:dev / npm run app:build
    ↓
scripts/tauri-runner.js（Node.js 构建编排器）
    ↓  读取 package.json → atlasConfig.features
    ↓  检查 kuzu/lbug 冲突
    ↓  拼接 --features 参数
    ↓
npx tauri dev/build --features neo4j,lbug -- --no-default-features
    ↓
Vite 构建前端 → dist/    +    Cargo 编译 Rust → src-tauri/target/
    ↓
Tauri 打包 → src-tauri/target/release/bundle/
```

Web 镜像采用多阶段构建。第一阶段根据根目录锁文件执行 `npm ci` 和 `npm run build`，第二阶段使用 `web/package-lock.json` 安装后端依赖并复制 `dist/` 和运行脚本。容器以 `node` 用户启动，无需 Rust 或桌面运行时。

## 2、脚本命令

| 命令 | 等价操作 | 说明 |
|------|---------|------|
| `npm run dev` | `vite` | 启动 Vite，浏览器的 `/api` 请求转到本机 8080 |
| `npm run build` | `tsc && vite build` | 前端生产构建 |
| `npm run app:dev` | `node scripts/tauri-runner.js dev` | 完整开发模式（前端 + 后端） |
| `npm run app:build` | `node scripts/tauri-runner.js build` | 正式打包 |
| `npm run tauri` | `tauri` | 直接调用 Tauri CLI |
| `npm run web:start` | `node web/server.mjs` | 启动 API 和静态页面服务 |
| `npm test` | Node 测试运行器 | 前端查询构造、画布数据和结果转换 |
| `npm run test:web` | `npm --prefix web test` | Web 接口与查询模板测试 |
| `npm run test:e2e` | `node scripts/web-e2e.mjs` | 用 Chromium 访问隔离的 Neo4j 演示环境 |

## 3、tauri-runner.js 详解

`scripts/tauri-runner.js` 是构建编排器，负责将前端配置转换为 Cargo 编译参数：

### （1）核心逻辑

```javascript
// 1. 读取 package.json 中的 atlasConfig.features
const features = pkg.atlasConfig.features;

// 2. 冲突检查
if (features.includes('kuzu') && features.includes('lbug')) {
    console.error('[Atlas Config] 配置冲突：features 同时包含 "kuzu" 和 "lbug"。');
    process.exit(1);
}

// 3. 拼接 Tauri CLI 参数
const tauriArgs = [command];           // dev 或 build
tauriArgs.push('--features', features.join(','));

// 4. 传递 Cargo 参数
tauriArgs.push('--');
tauriArgs.push('--no-default-features');

// 5. 启动子进程
spawn('npx', ['tauri', ...tauriArgs], { stdio: 'inherit', cwd: rootDir });
```

### （2）参数传递链

```text
package.json atlasConfig.features: ["neo4j", "lbug"]
    ↓
tauri-runner.js: --features neo4j,lbug -- --no-default-features
    ↓
Tauri CLI: cargo build --features neo4j,lbug --no-default-features
    ↓
Cargo: 编译时启用 neo4j 和 lbug feature
```

### （3）日志输出

```text
======================================================
[Atlas Config] 数据库按需编译配置已生效
当前启用的数据库特性 (Features): neo4j, lbug
可在 package.json 的 "atlasConfig.features" 字段中修改
======================================================
```

## 4、Cargo Features

```toml
# src-tauri/Cargo.toml
[features]
default = ["neo4j", "lbug"]    # 默认特性
neo4j = ["dep:neo4rs"]          # 启用 Neo4j 驱动
lbug = ["dep:lbug"]             # 启用 Ladybug 驱动
kuzu = ["dep:kuzu"]             # 启用 Kuzu 驱动
```

当 `--no-default-features` 传入时，Cargo 不会启用 `default` 中的特性，完全由 `--features` 参数控制。

## 5、条件编译

Cargo feature 通过 `#[cfg(feature = "...")]` 在 Rust 代码中实现条件编译：

```rust
// database/mod.rs
#[cfg(feature = "kuzu")]
pub mod kuzu;                    // 仅启用 kuzu 时编译 kuzu 模块

// database/mod.rs
match db_type {
    #[cfg(feature = "neo4j")]
    "neo4j" => neo4j::connect(state, req).await,
    #[cfg(feature = "lbug")]
    "lbug" => lbug::connect(state, req).await,
    // ...
}
```

## 6、前端自动适配

`initialize()` 在桌面端调用 `get_supported_dbs`，`ConnectView` 根据返回列表显示可用引擎。如果当前选中的引擎未编译，则切换到列表中的第一项。Web 端只支持 Neo4j，根据 `GET /api/config` 选择只读或登录界面。

## 7、验证构建

从仓库根目录运行以下命令。普通 Web 测试不要求启动数据库，显式启用后才执行 Neo4j 集成测试。

```bash
npm ci
npm --prefix web ci
npm test
npm run test:web
npm run build
```

桌面嵌入式驱动的测试会创建独立的临时路径，两个特性需分开执行。

```bash
cargo test --manifest-path src-tauri/Cargo.toml --no-default-features --features lbug --test embedded
cargo test --manifest-path src-tauri/Cargo.toml --no-default-features --features kuzu --test embedded
```

运行浏览器验收时，请准备只包含 `examples/team.cypher` 示例数据的独立 Neo4j 实例，设置 `NEO4J_URI`、`NEO4J_USER` 和 `NEO4J_PASSWORD`。先完成前端构建，然后执行以下命令。测试会创建、编辑并清理本次测试的 `Workshop` 节点及相连关系。

```bash
npx playwright install chromium
ATLAS_TEST_NEO4J=1 npm run test:e2e
```

`ATLAS_SCREENSHOTS` 可指定截图目录。若设置 `ATLAS_VIEWER_URL`，只读部分将访问该部署，登录部分仍连接上述隔离实例。更多后端联调步骤见 [Neo4j 集成测试](../../03-database-engines/02-neo4j.md)。

---
- 上一篇：[05-theme-system.md](../03-frontend/05-theme-system.md)
- 下一篇：[02-feature-flags.md](./02-feature-flags.md)
- 返回索引：[docs/README.md](../../README.md)
