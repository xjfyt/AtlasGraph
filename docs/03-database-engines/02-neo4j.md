# 二、Neo4j 远程驱动

> **对应代码** `src-tauri/src/database/neo4j.rs`、`src-tauri/src/database/neo4j/projection.rs`、`web/database.mjs`、`web/results.mjs`、`src/utils/cypher.ts`
>
> **维护提示** 驱动版本、列顺序、ID 或查询策略变化时检查本页。

## 1、连接与切换业务库

桌面端使用 `neo4rs`，默认 URI 为 `bolt://localhost:7687`，用户名和数据库名均默认为 `neo4j`，密码由用户输入。通过 Docker 启动演示库时，桌面端请使用宿主机映射的 Bolt 端口，详见[配置参考](../02-getting-started/03-configuration.md)。

1. `connect()` 校验连接参数，构造驱动，在目标业务库运行 `RETURN 1 AS ping`。验证通过后将驱动和业务库名一起存入 `Session`。
2. `list_databases()` 在 `system` 上执行 `SHOW DATABASES`，过滤系统库。客户端仅在可用业务库多于一个时显示切换下拉框。
3. `switch_database()` 先验证目标库。若为空、是 `system`、不可用或无权访问，切换失败并保留原目标库。
4. `disconnect()` 清除 Neo4j 的连接槽，不影响另一个已连接的嵌入式引擎。

Web 端的目标地址和库名由管理员配置。`viewer` 只允许固定查询模板，`login` 使用每位访客自己的账号。请在数据库侧控制账号权限。页面固定目标库也不能替代数据库授权。

## 2、从 Cypher 到查询结果

以下查询使用 `examples/team.cypher` 中的演示数据。

```cypher
MATCH p=(project:Project)<-[:WORKS_ON]-(person:Person)
RETURN p, person.name AS member, project.name AS projectName
ORDER BY member, projectName
```

路径从项目走向人员，但数据库保存的 `WORKS_ON` 箭头仍从人员指向项目。画布按存储方向绘制，Table 可展开路径，另两列保留名称。下列查询只返回标量，由 Table 显示。

```cypher
MATCH (person:Person)-[:WORKS_ON]->(project:Project)
RETURN project.name AS projectName, count(person) AS members
ORDER BY members DESC, projectName
```

在未改动的演示库里，第一条查询应返回 4 条路径，第二条查询返回 2 行，星图与灯塔各有 2 名成员。周明同时参与两个项目，因此图中一共只有 3 名不同人员。

桌面端逐行消费 Bolt 结果流，将查询阶段和拉取阶段的错误都传回前端。节点、关系、路径、列表和映射会递归转换。超出 JavaScript 安全整数范围的整数转成十进制字符串。不同驱动的列顺序可能不同，读取时使用响应的 `columns` 与 `rows` 配对。

### 保留表格列顺序

桌面和 Android 使用的 `neo4rs` 只公开行中的无序键集合。客户端从顶层 `RETURN` 识别变量、属性、函数和显式别名。第一行到达后，客户端核对全部列名，按对应的键读取每个值。即使查询没有命中，明确的列名也会保留在 `columns` 中。下面这条语句会返回 `["projectName", "members"]` 和空的 `rows`。

```cypher
MATCH (person:Person)-[:WORKS_ON]->(project:Project)
RETURN project.name AS projectName, count(person) AS members
ORDER BY members DESC LIMIT 0
```

如果使用 `RETURN *`、只有 `SHOW` 或无法确认列名，客户端按实际返回的列名排序。此时没有任何数据行就没有列名。复杂表达式建议用 `AS` 命名。客户端不会为了读取列名再次执行查询。

## 3、ID 和方向

桌面驱动返回数字形式的内部 ID，Web 驱动使用 `elementId`。`matchId()` 对纯数字字符串使用 `id()`，对其他 Neo4j ID 使用 `elementId()`。节点和关系分开去重，即使两个对象的 ID 字符串相同也不能合并。跨查询或跨库追踪实体时，应保存数据集中的稳定业务键，例如示例中的 `code`。

## 4、图谱概览

节点总数单独通过 `MATCH (n) RETURN count(n)` 取得。节点可能有多个标签或没有标签，标签计数之和不一定等于节点总数。关系按实际类型统计一次。有其他用户修改数据库后，点击“刷新概览”获取新计数，再运行查询更新画布。

## 5、集成测试

仅对独立的 Neo4j 测试实例运行以下命令。先在当前终端设置 `NEO4J_URI`、`NEO4J_USER` 和 `NEO4J_PASSWORD`，并确保测试用户能读写 `neo4j` 业务库。这些测试会创建并清理带有本次运行标记的实体。

当前固定使用 `neo4rs 0.9.0-rc.12`。0.8 系列将 Bolt 的部分负整数读为正数，也会改变反向路径里的关系索引。更换驱动时，尤其要检查 `-16` 与 `240`、`-1` 与 `255` 能否正确区分，并验证反向路径、空结果列名和拉取期间的错误。

```bash
cargo test --manifest-path src-tauri/Cargo.toml --no-default-features --features neo4j --test neo4j -- --ignored
npm --prefix web ci
ATLAS_TEST_NEO4J=1 npm run test:web
```

---
- 上一篇：[01-overview.md](./01-overview.md)
- 下一篇：[03-ladybug.md](./03-ladybug.md)
- 返回索引：[docs/README.md](../README.md)
