# Ladybug 集成

> **旧版归档**　本文记录早期桌面版的实现。请查阅现行文档[Ladybug 嵌入式驱动](../../../03-database-engines/03-ladybug.md)。
>
> [归档目录](../../README.md) · [现行文档索引](../../../README.md)

**相关源码（现行版本）**

- [lbug.rs](../../../../src-tauri/src/database/lbug.rs)
- [mod.rs](../../../../src-tauri/src/database/mod.rs)

## 目录

1. [连接管理](#连接管理)
2. [自动创建机制](#自动创建机制)
3. [只读模式](#只读模式)
4. [查询执行](#查询执行)
5. [结果解析](#结果解析)
6. [CHECKPOINT 机制](#checkpoint-机制)
7. [Schema 统计](#schema-统计)
8. [ID 格式](#id-格式)

## 连接管理

Ladybug 是一个本地嵌入式图数据库，通过 `lbug` crate 直接操作数据库文件，无需网络连接。

连接流程：

```mermaid
flowchart TD
    A[接收连接请求] --> B{路径为空?}
    B -->|是| C[返回错误]
    B -->|否| D[检查父目录]
    D --> E{父目录存在?}
    E -->|否| F[创建父目录]
    E -->|是| G{数据库文件存在?}
    F --> G
    G -->|否| H[标记 auto_created]
    G -->|是| I[直接打开]
    H --> J{只读模式?}
    J -->|是| K[先创建再以只读打开]
    J -->|否| L[以读写模式创建并打开]
    I --> M[Database::new]
    K --> M
    L --> M
    M --> N[验证连接]
    N --> O[存储到 AppState]
```

**图表来源**
- [lbug.rs](../../../../src-tauri/src/database/lbug.rs)

## 自动创建机制

当指定路径不存在时，Ladybug 会自动创建新的空数据库：

1. 检测 `!db_path.exists()`，标记 `auto_created = true`
2. 若为只读模式，先以默认配置创建数据库（生成文件），再以只读模式重新打开
3. 返回 `ConnectResponse` 中 `auto_created = true`
4. 前端收到 `auto_created` 后，不执行默认查询（因为空库无数据），并显示「已自动创建」提示

## 只读模式

通过 `SystemConfig::default().read_only(true)` 配置。只读模式的限制：

- 不能执行写操作（CREATE/DELETE/SET 等）
- 同一数据库可以同时有多个只读实例
- 但不能在已有读写实例时附加只读实例

## 查询执行

Ladybug 的查询执行相对简单，不区分读写路径：

```rust
let conn = Connection::new(db)?;
let result = conn.query(cypher)?;
// 遍历结果
for row in result {
    for val in row { traverse_value(&val, &mut nodes, &mut edges); }
}
```

写查询后自动执行 `CHECKPOINT;` 确保数据持久化。

## 结果解析

Ladybug 使用自己的值类型系统（`lbug::Value`），通过 `traverse_value` 递归解析：

| LbugValue 类型 | 处理方式 |
|---------------|---------|
| `Node(n_val)` | 提取为 GraphNode |
| `Rel(r_val)` | 提取为 GraphEdge |
| `RecursiveRel` | 递归提取节点和关系列表 |
| `List` / `Array` | 递归遍历子元素 |
| `Struct` | 递归遍历字段值 |
| `Map` | 递归遍历键值对 |
| `Union` | 提取内部值 |

节点提取逻辑：

```rust
fn extract_node(node: &NodeVal) -> GraphNode {
    let mut props = serde_json::Map::new();
    for (k, v) in node.get_properties() {
        props.insert(k, val_to_json(v));
    }
    props.insert("_labels", json!([node.get_label_name()]));
    GraphNode {
        id: format!("{}:{}", node.get_node_id().table_id, node.get_node_id().offset),
        properties: Value::Object(props),
    }
}
```

## CHECKPOINT 机制

Ladybug 在写查询后自动执行 `CHECKPOINT;`，将内存中的修改刷入磁盘。这是一个同步操作，确保数据持久化。

## Schema 统计

Ladybug 通过 `CALL show_tables() RETURN *` 获取表列表，然后对每个 NODE TABLE 和 REL TABLE 分别执行 `count` 查询。

解析逻辑需要从返回的行中识别表名和表类型（NODE/REL），然后累加计数。

## ID 格式

Ladybug 使用复合 ID：`{table_id}:{offset}`

- `table_id`：节点表的内部标识
- `offset`：节点在表中的偏移量

前端通过 `lbugOffset(id)` 函数提取 offset 部分，用于构建 Cypher 查询中的 `offset(id(n)) = N` 条件。
