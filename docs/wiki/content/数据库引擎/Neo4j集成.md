# Neo4j 集成

> **旧版归档**　本文记录旧版桌面端的 Neo4j 驱动，现行依赖和返回格式已有变化。请查阅现行文档[Neo4j 远程驱动](../../../03-database-engines/02-neo4j.md)、[Web 部署](../../../07-user-guide/02-web.md)。
>
> [归档目录](../../README.md) · [现行文档索引](../../../README.md)

**相关源码（现行版本）**

- [neo4j.rs](../../../../src-tauri/src/database/neo4j.rs)
- [mod.rs](../../../../src-tauri/src/database/mod.rs)

## 目录

1. [连接管理](#连接管理)
2. [查询执行](#查询执行)
3. [事务处理](#事务处理)
4. [结果解析](#结果解析)
5. [Schema 统计](#schema-统计)
6. [多数据库支持](#多数据库支持)

## 连接管理

Neo4j 通过 Bolt 协议远程连接，使用 `neo4rs` crate 作为驱动。

连接流程：

```mermaid
sequenceDiagram
    participant 前端
    participant neo4j.rs
    participant Neo4j Server

    前端->>neo4j.rs: connect(state, req)
    neo4j.rs->>neo4j.rs: 验证 URI/密码非空
    neo4j.rs->>neo4j.rs: ConfigBuilder 构建配置
    neo4j.rs->>Neo4j Server: Graph::connect(config)
    Neo4j Server-->>neo4j.rs: Graph 实例
    neo4j.rs->>Neo4j Server: execute("RETURN 1 AS ping")
    Neo4j Server-->>neo4j.rs: 验证成功
    neo4j.rs->>neo4j.rs: 存储 Graph 到 AppState
    neo4j.rs->>neo4j.rs: 更新 ConnectionInfo
    neo4j.rs-->>前端: ConnectResponse
```

**图表来源**
- [neo4j.rs](../../../../src-tauri/src/database/neo4j.rs)

连接参数：

| 参数 | 默认值 | 说明 |
|------|--------|------|
| uri | - | Bolt 地址，如 `neo4j://localhost:7687` |
| user | `neo4j` | 用户名 |
| password | 无默认值 | 使用自己的密码，在连接表单中输入 |
| database | `neo4j` | 数据库名 |

连接验证通过执行 `RETURN 1 AS ping` 实现。

## 查询执行

查询分为读和写两种路径：

- **读查询**：直接通过 `graph.execute_on(&db, query(cypher))` 执行
- **写查询**：通过事务执行（`start_txn_on` -> `execute` -> `commit`）

写查询的判定基于 `is_write_query` 函数，检测 Cypher 中是否包含 `CREATE`、`MERGE`、`SET`、`DELETE`、`REMOVE`、`DETACH` 等关键字。

## 事务处理

写查询使用显式事务：

```rust
let mut txn = graph.start_txn_on(db.to_string()).await?;
let mut stream = txn.execute(query(cypher)).await?;
// 遍历结果
loop {
    match stream.next(txn.handle()).await {
        Ok(Some(row)) => process_row(...),
        Ok(None) => break,
        Err(e) => { txn.rollback().await; return Err(...); }
    }
}
txn.commit().await?;
```

事务保证写操作的原子性：执行失败时自动回滚。

## 结果解析

Neo4j 返回的 Row 中可能包含三种类型的图元素：

| 类型 | 处理方式 |
|------|---------|
| `neo4rs::Node` | 提取 ID、labels、所有属性 |
| `neo4rs::Relation` | 提取 ID、type、source/target、属性 |
| `neo4rs::Path` | 遍历路径中的所有节点和关系 |

属性转换通过 `bolt_to_json` 函数，支持 Null、Boolean、Integer、Float、String、List、Map、Bytes 等 Bolt 类型到 JSON 的映射。

节点属性中注入 `_labels` 字段，存储标签数组。

## Schema 统计

`get_schema_stats` 通过四条查询聚合 Schema 信息：

```cypher
-- 总节点数
MATCH (n) RETURN count(n) AS c

-- 总关系数
MATCH ()-[r]->() RETURN count(r) AS c

-- 各标签计数
MATCH (n) WITH labels(n) AS labels UNWIND labels AS label
RETURN label, count(*) AS c

-- 各关系类型计数
MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS c
```

结果按计数降序排列。

## 多数据库支持

Neo4j 支持多数据库切换：

- `list_databases`：通过 `SHOW DATABASES` 命令（在 system 数据库执行）获取数据库列表
- `switch_database`：更新 `ConnectionInfo.database` 字段，后续查询自动使用新数据库
- 前端通过下拉框选择数据库，切换后自动刷新 Schema 并执行默认查询
