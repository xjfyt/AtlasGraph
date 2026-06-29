# 三、Ladybug 本地嵌入式驱动

> **对应代码**：`src-tauri/src/database/lbug.rs`
> **维护提示**：Ladybug 驱动逻辑变更时同步更新本文档。

## 1、概述

Ladybug 是一款高性能本地嵌入式关系型图数据库，派生自 Kuzu。通过 `lbug` crate（v0.15.3）直接在进程内操作数据库文件，无需独立服务端进程。支持自动创建空数据库和只读模式。

## 2、连接流程

```rust
// lbug::connect() 核心逻辑
pub async fn connect(state: &AppState, req: &ConnectRequest) -> Result<ConnectResponse, AppError> {
    // 1. 校验路径非空
    // 2. 自动创建父目录（如不存在）
    // 3. 若路径不存在且只读模式 → 先创建空库再以只读打开
    // 4. Database::new(path, SystemConfig::default().read_only(read_only))
    // 5. 写入 AppState.lbug_db 和 connection_info
    // 6. 非新建库时执行验证查询
}
```

### （1）连接参数

| 参数 | 来源 | 默认值 | 说明 |
|------|------|--------|------|
| `lbug_path` | `ConnectRequest.lbug_path` | `./data/db/graph.lbug` | 数据库文件路径 |
| `read_only` | `ConnectRequest.read_only` | `false` | 是否只读模式 |

### （2）自动创建机制

当指定路径不存在时：
- **读写模式**：`Database::new()` 会自动创建空数据库文件
- **只读模式**：先以读写模式创建空库，关闭后重新以只读模式打开

连接成功后返回 `ConnectResponse.auto_created = true`，前端会显示"新建库"提示。

### （3）连接验证

非新建库时，执行 `MATCH (n) RETURN n LIMIT 1` 验证数据库可访问性。

## 3、查询执行

```rust
// lbug::execute()
let conn = Connection::new(db)?;
let result = conn.query(cypher)?;
// 遍历 result 中的行和值，提取节点和关系
```

### （1）结果遍历

Ladybug 返回的结果是 `Vec<Vec<LbugValue>>` 的行集合。`traverse_value()` 函数递归遍历每行中的值：

| LbugValue 类型 | 处理方式 |
|---------------|---------|
| `Node(n_val)` | 提取为 `GraphNode` |
| `Rel(r_val)` | 提取为 `GraphEdge` |
| `RecursiveRel { nodes, rels }` | 递归提取路径中的节点和关系 |
| `List` / `Array` | 递归遍历子元素 |
| `Struct` / `Map` | 递归遍历字段/键值对 |
| `Union { value, .. }` | 递归处理内部值 |
| 其他标量 | 忽略 |

### （2）节点 ID 格式

Ladybug 节点 ID 由 `table_id` 和 `offset` 组成：

```rust
// lbug::extract_node()
GraphNode {
    id: format!("{}:{}", node.get_node_id().table_id, node.get_node_id().offset),
    // ...
}
```

前端通过 `lbugOffset(id)` 函数提取 `offset` 部分用于 Cypher WHERE 条件。

### （3）写查询后 CHECKPOINT

```rust
if super::is_write_query(cypher) {
    let _ = conn.query("CHECKPOINT;");
}
```

写查询执行后自动执行 `CHECKPOINT`，确保数据持久化到磁盘。

### （4）值到 JSON 转换

`val_to_json()` 函数处理 Ladybug 类型到 JSON 的映射：

| LbugValue | JSON |
|-----------|------|
| `Null` | `null` |
| `Bool` | `true` / `false` |
| `Int8/16/32/64` | number |
| `UInt8/16/32/64` | number |
| `Float/Double` | number |
| `String` | string |
| `Date` | string (ISO 格式) |
| `Timestamp` | string (ISO 格式) |
| `Interval` | string |
| `List` | array |
| 其他 | string (Debug 格式) |

## 4、Schema 统计

```rust
// lbug::get_schema_stats()
conn.query("CALL show_tables() RETURN *")  // 获取所有表
// 解析 NODE 表和 REL 表
// 对每个 NODE 表执行 MATCH (n:Label) RETURN count(n)
// 对每个 REL 表执行 MATCH ()-[r:Type]->() RETURN count(r)
```

通过 `show_tables()` 系统调用获取表列表，按类型（NODE / REL）分类后逐一统计计数。

## 5、并发限制

Ladybug 的并发模型：

| 模式 | 说明 |
|------|------|
| 1 个读写实例 | 独占访问 |
| 多个只读实例 | 共享访问 |
| 1 读写 + N 只读 | **不支持** |

如果尝试在已有读写实例运行时打开只读实例，会返回错误：

```
Could not set lock on file
```

前端通过 `friendlyDbError()` 将此错误翻译为用户友好的中文提示。

## 6、前端 ID 定位

Ladybug/Kuzu 的节点 ID 格式为 `table_id:offset`（如 `"0:42"`）。前端构建 Cypher 时：

```typescript
// 节点定位
const off = lbugOffset(id);  // 提取 offset
`MATCH (n) WHERE offset(id(n)) = ${off} ...`

// 关系定位（需要 source + target + label）
const srcOff = lbugOffset(edge.source);
const dstOff = lbugOffset(edge.target);
`MATCH (a)-[r:\`${label}\`]->(b) WHERE offset(id(a)) = ${srcOff} AND offset(id(b)) = ${dstOff} ...`
```

> **注意**：Ladybug 的关系删除需要同时指定源节点、目标节点和关系类型，不像 Neo4j 可以直接用 `elementId(r)` 定位。

---
- 上一篇：[02-neo4j.md](./02-neo4j.md)
- 下一篇：[04-kuzu.md](./04-kuzu.md)
- 返回索引：[docs/README.md](../README.md)
