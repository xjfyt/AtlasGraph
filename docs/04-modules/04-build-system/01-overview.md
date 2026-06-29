# 一、构建系统总览

> **对应代码**：`scripts/tauri-runner.js`、`package.json`（scripts + atlasConfig）、`src-tauri/Cargo.toml`
> **维护提示**：修改构建流程或新增脚本时同步更新本文档。

## 1、构建流程

AtlasGraph 的构建分为三个阶段：

```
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

## 2、脚本命令

| 命令 | 等价操作 | 说明 |
|------|---------|------|
| `npm run dev` | `vite` | 仅启动前端开发服务器 |
| `npm run build` | `tsc && vite build` | 前端生产构建 |
| `npm run app:dev` | `node scripts/tauri-runner.js dev` | 完整开发模式（前端 + 后端） |
| `npm run app:build` | `node scripts/tauri-runner.js build` | 正式打包 |
| `npm run tauri` | `tauri` | 直接调用 Tauri CLI |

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

```
package.json atlasConfig.features: ["neo4j", "lbug"]
    ↓
tauri-runner.js: --features neo4j,lbug -- --no-default-features
    ↓
Tauri CLI: cargo build --features neo4j,lbug --no-default-features
    ↓
Cargo: 编译时启用 neo4j 和 lbug feature
```

### （3）日志输出

```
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

// lib.rs
#[cfg(feature = "neo4j")]
dbs.push("neo4j".to_string());  // 仅启用 neo4j 时返回 neo4j 引擎名

// database/mod.rs
match db_type.as_str() {
    #[cfg(feature = "neo4j")]
    "neo4j" => neo4j::connect(state, req).await,
    #[cfg(feature = "lbug")]
    "lbug" => lbug::connect(state, req).await,
    // ...
}
```

## 6、前端自动适配

前端通过 `invoke("get_supported_dbs")` 获取编译时启用的引擎列表，动态显示连接面板：

```typescript
useEffect(() => {
    invoke<string[]>("get_supported_dbs").then(dbs => {
        dbStore.setSupportedDbs(dbs);
        if (dbs.length > 0 && !dbs.includes(dbStore.dbType)) {
            dbStore.setDbType(dbs[0]);
        }
    });
}, []);
```

`ConnectView` 根据 `supportedDbs` 渲染对应的引擎切换按钮。

---
- 上一篇：[05-theme-system.md](../03-frontend/05-theme-system.md)
- 下一篇：[02-feature-flags.md](./02-feature-flags.md)
- 返回索引：[docs/README.md](../../README.md)
