# Kuzu 集成

> **旧版归档**　本文记录早期桌面版的实现。请查阅现行文档[Kuzu 嵌入式驱动](../../../03-database-engines/04-kuzu.md)。
>
> [归档目录](../../README.md) · [现行文档索引](../../../README.md)

**相关源码（现行版本）**

- [kuzu.rs](../../../../src-tauri/src/database/kuzu.rs)
- [Cargo.toml](../../../../src-tauri/Cargo.toml)
- [mod.rs](../../../../src-tauri/src/database/mod.rs)

## 目录

1. [概述](#概述)
2. [与 Ladybug 的异同](#与-ladybug-的异同)
3. [连接管理](#连接管理)
4. [查询执行与结果解析](#查询执行与结果解析)
5. [编译互斥约束](#编译互斥约束)

## 概述

Kuzu 是一个嵌入式图数据库，与 Ladybug 共享相同的 Cypher 查询接口。AtlasGraph 通过 `kuzu` crate（v0.11.3）集成 Kuzu。

## 与 Ladybug 的异同

| 方面 | Ladybug | Kuzu |
|------|---------|------|
| crate | lbug 0.15.3 | kuzu 0.11.3 |
| 来源 | Kuzu 的 fork/变体 | 原始项目 |
| 值类型 | `lbug::Value` | `kuzu::Value` |
| 节点/关系类型 | `NodeVal` / `RelVal` | `NodeVal` / `RelVal` |
| CHECKPOINT | 写后自动执行 | 不执行 |
| Schema 查询 | `CALL show_tables() RETURN *` | `CALL show_tables() RETURN *` |
| 连接验证 | 执行测试查询 | 不执行 |
| 默认启用 | 是 | 否 |
| 文件扩展名 | `.lbug` | `.kuzu` |

两者的代码结构几乎完全相同（lbug.rs 和 kuzu.rs 行对行对应），差异仅在于类型名称和少量行为细节。

## 连接管理

Kuzu 的连接流程与 Ladybug 基本一致：

1. 验证路径非空
2. 创建父目录（如不存在）
3. 检测是否自动创建
4. 以指定模式（读写/只读）打开数据库
5. 存储到 AppState

唯一区别：Kuzu 不执行连接验证查询。

## 查询执行与结果解析

Kuzu 的查询执行和结果解析逻辑与 Ladybug 完全对称：

- 使用 `Connection::new(db)` 创建连接
- 使用 `conn.query(cypher)` 执行查询
- 使用相同的 `traverse_value` 递归模式解析结果
- 不执行 CHECKPOINT

值类型映射（`val_to_json`）支持的类型：

| KuzuValue | JSON |
|-----------|------|
| Null | null |
| Bool | boolean |
| Int8/16/32/64 | number |
| UInt8/16/32/64 | number |
| Float/Double | number |
| String | string |
| Date | string (ISO) |
| Timestamp | string (ISO) |
| Interval | string |
| List | array |

## 编译互斥约束

Kuzu 和 Ladybug 不能同时编译，因为 lbug 派生自 kuzu，两者静态链接了相同的 C/C++ 依赖（CRoaring、Parquet 等），会导致链接阶段符号冲突。

约束在三个层面强制执行：

**1. Cargo 编译时**

```rust
#[cfg(all(feature = "kuzu", feature = "lbug"))]
compile_error!("feature `kuzu` 与 `lbug` 不能同时启用...");
```

**2. 构建脚本预检**

```javascript
// scripts/tauri-runner.js
if (features.includes('kuzu') && features.includes('lbug')) {
    console.error('配置冲突：features 同时包含 "kuzu" 和 "lbug"');
    process.exit(1);
}
```

**3. 推荐配置**

```json
{
    "atlasConfig": {
        "features": ["neo4j", "lbug"]  // 或 ["neo4j", "kuzu"]
    }
}
```
