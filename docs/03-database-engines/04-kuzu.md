# 四、Kuzu 本地嵌入式驱动

> **对应代码**：`src-tauri/src/database/kuzu.rs`
> **维护提示**：Kuzu 驱动逻辑变更时同步更新本文档。

## 1、概述

Kuzu 是一款本地嵌入式分析型极速关系图数据库。通过 `kuzu` crate（v0.11.3）直接在进程内操作数据库目录，无需独立服务端进程。Kuzu 驱动的代码结构与 Ladybug 驱动高度相似（Ladybug 派生自 Kuzu），主要差异在 crate 名称和部分 API 细节。

## 2、连接流程

```rust
// kuzu::connect() 核心逻辑
pub async fn connect(state: &AppState, req: &ConnectRequest) -> Result<ConnectResponse, AppError> {
    // 1. 校验路径非空
    // 2. 自动创建父目录（如不存在）
    // 3. 若路径不存在且只读模式 → 先创建空库再以只读打开
    // 4. Database::new(path, SystemConfig::default().read_only(read_only))
    // 5. 写入 AppState.kuzu_db 和 connection_info
}
```

### （1）连接参数

| 参数 | 来源 | 默认值 | 说明 |
|------|------|--------|------|
| `kuzu_path` | `ConnectRequest.kuzu_path` | `./data/db/graph.kuzu` | 数据库目录路径 |
| `read_only` | `ConnectRequest.read_only` | `false` | 是否只读模式 |

### （2）与 Ladybug 的差异

| 差异点 | Ladybug | Kuzu |
|--------|---------|------|
| 默认路径后缀 | `.lbug` | `.kuzu` |
| 连接验证 | 执行验证查询 | 不执行验证查询 |
| 写后 CHECKPOINT | 自动执行 | 不执行 |
| Crate 版本 | `lbug` 0.15.3 | `kuzu` 0.11.3 |
| `Connection::new` | 需要 `&Database` 引用 | 需要 `&Database` 引用 |

## 3、查询执行

```rust
// kuzu::execute()
let conn = Connection::new(db)?;
let result = conn.query(cypher)?;
// 遍历 result 中的行和值，提取节点和关系
```

查询执行逻辑与 Ladybug 完全一致，使用相同的 `traverse_value()`、`extract_node()`、`extract_rel()` 函数模式。唯一的区别是使用 `kuzu::Value`、`kuzu::NodeVal`、`kuzu::RelVal` 类型。

### （1）结果解析

| KuzuValue 类型 | 处理方式 |
|---------------|---------|
| `Node(n_val)` | 提取为 `GraphNode` |
| `Rel(r_val)` | 提取为 `GraphEdge` |
| `RecursiveRel { nodes, rels }` | 递归提取路径中的节点和关系 |
| `List` / `Array` | 递归遍历子元素 |
| `Struct` / `Map` | 递归遍历字段/键值对 |
| `Union { value, .. }` | 递归处理内部值 |
| 其他标量 | 忽略 |

### （2）节点 ID 格式

与 Ladybug 相同，使用 `table_id:offset` 格式：

```rust
GraphNode {
    id: format!("{}:{}", node.get_node_id().table_id, node.get_node_id().offset),
}
```

## 4、Schema 统计

```rust
// kuzu::get_schema_stats()
conn.query("CALL show_tables() RETURN *")
// 与 Ladybug 相同的逻辑：解析 NODE/REL 表，逐一统计计数
```

## 5、Kuzu 与 Ladybug 的代码复用

由于 Ladybug 派生自 Kuzu，两者的驱动代码结构几乎完全相同。主要差异点：

| 文件 | 差异 |
|------|------|
| `lbug.rs` | `use lbug::{Connection, Database, ...}` |
| `kuzu.rs` | `use kuzu::{Connection, Database, ...}` |
| `lbug.rs` → `execute()` | 写查询后执行 `CHECKPOINT` |
| `kuzu.rs` → `execute()` | 不执行 `CHECKPOINT` |
| `lbug.rs` → `connect()` | 非新建库时执行验证查询 |
| `kuzu.rs` → `connect()` | 不执行验证查询 |

如果未来需要大幅修改驱动逻辑，建议考虑抽取公共 trait 或宏来减少重复代码。

## 6、并发限制

Kuzu 的并发模型与 Ladybug 相同：

| 模式 | 说明 |
|------|------|
| 1 个读写实例 | 独占访问 |
| 多个只读实例 | 共享访问 |
| 1 读写 + N 只读 | **不支持** |

## 7、前端适配

Kuzu 的前端处理逻辑与 Ladybug 完全共享。`lbugOffset()` 函数名虽然包含 "lbug"，但实际上适用于所有 `table_id:offset` 格式的 ID，包括 Kuzu。

在 `App.tsx` 中，Ladybug 和 Kuzu 共用同一套 Cypher 构建逻辑：

```typescript
// dbType === "lbug" 或 "kuzu" 时使用相同的 ID 定位方式
const off = lbugOffset(id);
`MATCH (n) WHERE offset(id(n)) = ${off} ...`
```

---
- 上一篇：[03-ladybug.md](./03-ladybug.md)
- 下一篇：[01-overview.md](../04-modules/01-overview.md)
- 返回索引：[docs/README.md](../README.md)
