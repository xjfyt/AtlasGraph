# 一、数据库引擎总览

> **对应代码**：`src-tauri/src/database/mod.rs`、`src-tauri/Cargo.toml`（features 段）
> **维护提示**：新增数据库引擎时同步更新本文档及对比表。

## 1、引擎对比

| 特性 | Neo4j | Ladybug | Kuzu |
|------|-------|---------|------|
| 类型 | 远程服务 | 本地嵌入 | 本地嵌入 |
| 协议 | Bolt (TCP) | 内存映射 | 内存映射 |
| Rust Crate | `neo4rs` 0.8 | `lbug` 0.15.3 | `kuzu` 0.11.3 |
| Cypher 兼容性 | 完整 | 子集 | 子集 |
| 多数据库支持 | 支持 | 不支持 | 不支持 |
| 只读模式 | 不支持 | 支持 | 支持 |
| 自动创建库 | 不支持 | 支持 | 支持 |
| 并发限制 | 服务端管理 | 1 读写 或 多只读 | 1 读写 或 多只读 |
| 适用场景 | 生产环境、团队协作 | 本地开发、快速原型 | 分析型查询、嵌入式部署 |

## 2、引擎选择指南

### （1）选择 Neo4j 的场景

- 已有 Neo4j 生产环境需要可视化管理
- 需要多用户协作访问同一数据库
- 需要完整的 Cypher 语法支持
- 数据量较大，需要服务端集群支撑

### （2）选择 Ladybug 的场景

- 本地开发和快速原型验证
- 不想部署数据库服务端
- 需要随应用自动创建空数据库
- 数据量适中，单机即可处理

### （3）选择 Kuzu 的场景

- 需要分析型图查询（OLAP）
- 嵌入式部署，无需独立进程
- 对查询性能有较高要求

## 3、编译时互斥约束

Kuzu 与 Ladybug 不能在同一个二进制中共存。原因：

1. Ladybug 是 Kuzu 的 fork
2. 二者静态链接了同名的 C/C++ 依赖（CRoaring、Parquet 等）
3. 同时链接会导致符号冲突（`ld: symbol(s) not found`）

编译时通过两层拦截确保安全：

```rust
// src-tauri/src/database/mod.rs — Rust 编译时断言
#[cfg(all(feature = "kuzu", feature = "lbug"))]
compile_error!(
    "feature `kuzu` 与 `lbug` 不能同时启用：lbug 派生自 kuzu，..."
);
```

```javascript
// scripts/tauri-runner.js — Node.js 构建脚本拦截
if (features.includes('kuzu') && features.includes('lbug')) {
  console.error('[Atlas Config] 配置冲突：features 同时包含 "kuzu" 和 "lbug"。');
  process.exit(1);
}
```

## 4、统一接口

所有引擎驱动模块实现相同的接口签名（定义在 `database/mod.rs` 的 Facade 层）：

| 函数 | 签名 | 说明 |
|------|------|------|
| `connect` | `async fn(state, req) -> ConnectResponse` | 建立连接 |
| `execute` | `async fn(state, cypher) -> GraphData` | 执行查询 |
| `get_schema_stats` | `async fn(state) -> SchemaStats` | 获取 Schema 统计 |
| `disconnect` | `async fn(state, db_type) -> String` | 断开连接 |

额外的引擎特定函数：

| 函数 | Neo4j | Ladybug | Kuzu |
|------|-------|---------|------|
| `list_databases` | 支持 | 返回默认 | 返回默认 |
| `switch_database` | 支持 | 不支持 | 不支持 |

## 5、数据格式统一

所有引擎返回统一的 `GraphData` 结构：

```rust
pub struct GraphData {
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
}

pub struct GraphNode {
    pub id: String,           // Neo4j: elementId; Lbug/Kuzu: "table_id:offset"
    pub properties: Value,    // JSON 对象，包含 _labels 数组
}

pub struct GraphEdge {
    pub id: String,
    pub source: String,       // 源节点 ID
    pub target: String,       // 目标节点 ID
    pub label: String,        // 关系类型
    pub properties: Value,    // JSON 对象
}
```

---
- 上一篇：[03-configuration.md](../02-getting-started/03-configuration.md)
- 下一篇：[02-neo4j.md](./02-neo4j.md)
- 返回索引：[docs/README.md](../README.md)
