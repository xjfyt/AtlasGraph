# 二、Feature Flags（条件编译）

> **对应代码**：`src-tauri/Cargo.toml`（[features] 段）、`src-tauri/src/database/mod.rs`（compile_error!）、`scripts/tauri-runner.js`
> **维护提示**：新增 feature flag 或修改互斥规则时同步更新本文档。

## 1、Feature 定义

```toml
# src-tauri/Cargo.toml
[features]
default = ["neo4j", "lbug"]    # 默认编译组合
neo4j = ["dep:neo4rs"]          # Neo4j Bolt 协议驱动
lbug = ["dep:lbug"]             # Ladybug 嵌入式驱动
kuzu = ["dep:kuzu"]             # Kuzu 嵌入式驱动
```

每个 feature 对应一个 optional dependency：

```toml
[dependencies]
neo4rs = { version = "=0.9.0-rc.12", optional = true }
lbug = { version = "0.15.3", optional = true }
kuzu = { version = "0.11.3", optional = true }
```

## 2、Feature 组合矩阵

| neo4j | lbug | kuzu | 结果 | 说明 |
|:-----:|:----:|:----:|------|------|
| ✓ | ✓ | | 可配置 | **默认组合** |
| ✓ | | ✓ | 可配置 | 远程 + Kuzu |
| ✓ | | | 可配置 | 仅远程 |
| | ✓ | | 可配置 | 仅 Ladybug |
| | | ✓ | 可配置 | 仅 Kuzu |
| | ✓ | ✓ | **禁止组合** | 符号冲突 |
| ✓ | ✓ | ✓ | **禁止组合** | 符号冲突 |

上表表示代码允许的特性组合。实际可用的安装包还取决于目标平台及发布工作流。Web 服务不会读取 Cargo 特性，连接的数据库由环境变量配置。

## 3、互斥约束实现

### （1）Rust 编译时断言

```rust
// src-tauri/src/database/mod.rs
#[cfg(all(feature = "kuzu", feature = "lbug"))]
compile_error!(
    "feature `kuzu` 与 `lbug` 不能同时启用：lbug 派生自 kuzu，\
     二者静态链接的 CRoaring / Parquet 等 C/C++ 依赖会在链接阶段符号冲突。\
     请在 package.json 的 atlasConfig.features 中只保留其中一个。"
);
```

`compile_error!` 是 Rust 内置宏，在编译时产生错误，阻止构建继续。

### （2）Node.js 构建脚本拦截

```javascript
// scripts/tauri-runner.js
if (features.includes('kuzu') && features.includes('lbug')) {
    console.error('\x1b[31m[Atlas Config] 配置冲突：features 同时包含 "kuzu" 和 "lbug"。\x1b[0m');
    console.error('原因：lbug 是 kuzu 的 fork，二者静态链接了同名 C/C++ 依赖');
    process.exit(1);
}
```

在 `cargo` 命令启动前拦截，给出清晰的中文错误提示。

## 4、条件编译模式

### （1）模块级条件编译

```rust
#[cfg(feature = "kuzu")]
pub mod kuzu;          // 仅启用 kuzu 时编译整个模块

#[cfg(feature = "lbug")]
pub mod lbug;
```

### （2）结构体字段条件编译

```rust
pub struct AppState {
    #[cfg(feature = "neo4j")]
    neo4j_graph: Arc<Mutex<Option<neo4j::Session>>>,
    #[cfg(feature = "lbug")]
    pub lbug_db: Arc<Mutex<Option<::lbug::Database>>>,
    #[cfg(feature = "kuzu")]
    pub kuzu_db: Arc<Mutex<Option<::kuzu::Database>>>,
}
```

未启用的引擎不会在 `AppState` 中占用字段，减少内存开销。

### （3）match 分支条件编译

```rust
match db_type {
    #[cfg(feature = "neo4j")]
    "neo4j" => neo4j::connect(state, req).await,
    #[cfg(feature = "lbug")]
    "lbug" => lbug::connect(state, req).await,
    #[cfg(feature = "kuzu")]
    "kuzu" => kuzu::connect(state, req).await,
    other => Err(AppError::SystemError(format!("不支持的数据库类型: {}", other))),
}
```

未启用的引擎分支在编译时被移除，不会产生运行时开销。

### （4）函数级条件编译

```rust
#[tauri::command]
async fn get_supported_dbs() -> Result<Vec<String>, String> {
    Ok(vec![
        #[cfg(feature = "neo4j")]
        "neo4j".to_string(),
        #[cfg(feature = "lbug")]
        "lbug".to_string(),
        #[cfg(feature = "kuzu")]
        "kuzu".to_string(),
    ])
}
```

## 5、依赖版本锁定

| Crate | 版本 | 说明 |
|-------|------|------|
| `neo4rs` | 0.9.0-rc.12 | Neo4j Bolt 协议客户端 |
| `lbug` | 0.15.3 | Ladybug 嵌入式图数据库 |
| `kuzu` | 0.11.3 | Kuzu 嵌入式图数据库 |

`Cargo.toml` 定义版本要求，`Cargo.lock` 记录实际解析结果。`neo4rs` 使用精确版本约束，升级驱动前请运行[真实数据库集成测试](../../03-database-engines/02-neo4j.md)。

## 6、Release 优化

```toml
[profile.release]
panic = "abort"       # 减小体积
codegen-units = 1     # 最大化优化
lto = true            # 链接时优化
opt-level = "z"       # 体积优化
strip = true          # 剥离调试信息
```

开发模式下，两个嵌入式依赖各自使用以下优化配置。

```toml
[profile.dev.package.lbug]
opt-level = 3
debug = false

[profile.dev.package.kuzu]
opt-level = 3
debug = false
```

## 7、自定义 Feature 组合

修改 `package.json` 中的 `atlasConfig.features` 即可：

```json
{
    "atlasConfig": {
        "features": ["neo4j", "kuzu"]
    }
}
```

然后执行 `npm run app:dev` 或 `npm run app:build`，构建脚本会自动读取配置并传递给 Cargo。

---
- 上一篇：[01-overview.md](./01-overview.md)
- 下一篇：[01-coding-standards.md](../../05-maintenance/01-coding-standards.md)
- 返回索引：[docs/README.md](../../README.md)
