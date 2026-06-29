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
neo4rs = { version = "0.8", optional = true }
lbug = { version = "0.15.3", optional = true }
kuzu = { version = "0.11.3", optional = true }
```

## 2、Feature 组合矩阵

| neo4j | lbug | kuzu | 结果 | 说明 |
|:-----:|:----:|:----:|------|------|
| ✓ | ✓ | | 编译成功 | **默认组合** |
| ✓ | | ✓ | 编译成功 | 远程 + Kuzu |
| ✓ | | | 编译成功 | 仅远程 |
| | ✓ | | 编译成功 | 仅 Ladybug |
| | | ✓ | 编译成功 | 仅 Kuzu |
| | ✓ | ✓ | **编译失败** | 符号冲突 |
| ✓ | ✓ | ✓ | **编译失败** | 符号冲突 |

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
    pub neo4j_graph: Arc<Mutex<Option<neo4rs::Graph>>>,
    #[cfg(feature = "lbug")]
    pub lbug_db: Arc<Mutex<Option<::lbug::Database>>>,
    #[cfg(feature = "kuzu")]
    pub kuzu_db: Arc<Mutex<Option<::kuzu::Database>>>,
}
```

未启用的引擎不会在 `AppState` 中占用字段，减少内存开销。

### （3）match 分支条件编译

```rust
match db_type.as_str() {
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
    let mut dbs = Vec::new();
    #[cfg(feature = "neo4j")] dbs.push("neo4j".to_string());
    #[cfg(feature = "lbug")]  dbs.push("lbug".to_string());
    #[cfg(feature = "kuzu")]  dbs.push("kuzu".to_string());
    Ok(dbs)
}
```

## 5、依赖版本锁定

| Crate | 版本 | 说明 |
|-------|------|------|
| `neo4rs` | 0.8 | Neo4j Bolt 协议客户端 |
| `lbug` | 0.15.3 | Ladybug 嵌入式图数据库 |
| `kuzu` | 0.11.3 | Kuzu 嵌入式图数据库 |

版本锁定在 `Cargo.toml` 中显式指定，避免因 semver 兼容性导致的意外升级。

## 6、Release 优化

```toml
[profile.release]
panic = "abort"       # 减小体积
codegen-units = 1     # 最大化优化
lto = true            # 链接时优化
opt-level = "z"       # 体积优化
strip = true          # 剥离调试信息
```

开发模式下对 lbug 和 kuzu 使用最高优化（因为它们包含大量 C++ 代码，debug 模式下性能极差）：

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
        "features": ["neo4j", "kuzu"]    // 切换为 Neo4j + Kuzu
    }
}
```

然后执行 `npm run app:dev` 或 `npm run app:build`，构建脚本会自动读取配置并传递给 Cargo。

---
- 上一篇：[01-overview.md](./01-overview.md)
- 下一篇：[01-coding-standards.md](../../05-maintenance/01-coding-standards.md)
- 返回索引：[docs/README.md](../../README.md)
