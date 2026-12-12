# 三、Ladybug 本地嵌入式驱动

> **对应代码** `src-tauri/src/database/lbug.rs`、`src-tauri/src/database/embedded.rs`、`src/components/engines/LbugForm.tsx`
>
> **维护提示** 本地路径、文件格式、主键和关系 ID 的处理变化时同步更新本页。

## 1、打开或新建本地库

Ladybug 是嵌入式数据库，随默认桌面构建提供，无需启动服务。切换到 Ladybug，在“数据库路径”中输入完整路径，或使用文件按钮选择已有库。默认路径为 `./data/db/graph.lbug`。

| 路径状态 | 读写打开 | 只读打开 |
|----------|----------|----------|
| 已有的有效库 | 要求有访问和写入权限，且不存在冲突的文件锁 | 以只读方式访问 |
| 路径不存在 | 尝试创建父目录并初始化空库 | 返回“只读路径不存在”，不创建目录或文件 |

`lbug.rs` 将 `lbug_path` 和 `read_only` 传给 `embedded::connect`。该函数用 `SystemConfig::read_only` 设置打开模式，并以 `RETURN 1` 验证。新建库返回 `auto_created: true`，界面提示先建表。只读连接不会开放图形编辑，手动提交的写语句由数据库拒绝。

## 2、用空库验证表、主键和关系

请在新建的测试库中**逐条**运行，每行一次。若表已存在，请先确认当前连接，避免重复建表或插入相同主键。

```cypher
CREATE NODE TABLE Person(id INT64, name STRING, PRIMARY KEY(id))
CREATE NODE TABLE City(id INT64, name STRING, PRIMARY KEY(id))
CREATE REL TABLE LIVES_IN(FROM Person TO City, since INT64)
CREATE (p:Person {id:1, name:'Alice'}), (c:City {id:1, name:'Shanghai'}) RETURN p,c
MATCH (p:Person {id:1}), (c:City {id:1}) CREATE (p)-[r:LIVES_IN {since:2010}]->(c) RETURN p,r,c
```

两个节点的业务主键都为 1，属于不同的表。查询已提交的数据时运行以下语句，返回两个端点、关系及其内部 ID。

```cypher
MATCH (p:Person)-[r:LIVES_IN]->(c:City)
RETURN p, r, c, id(r) AS atlas_rel_id
```

在右侧详情中核对 `since`。要在画布中新建 `Person`，标签必须匹配表名，属性中必须包含与列类型相符且唯一的 `id`。新建关系也必须遵守关系表定义的方向和端点类型。

## 3、如何精确定位关系

本地内部 ID 含表号和偏移量，例如 `0:42`。`matchId()` 把两部分一起传给 `internal_id(0, 42)`，避免不同表中同偏移的记录相互影响。

本地驱动的关系对象缺少自身 ID。编辑时每行只直接返回一条关系，并补上 `id(r) AS atlas_rel_id`。如果只有端点和关系名，同一对节点间同类型的多条边可能在画布合并。此时先重新查询以取得真实 ID。通过画布保存关系后，客户端还会查询一次已提交的数据，避免沿用创建事务内的临时编号。

## 4、查询和概览

嵌入式驱动在工作线程中执行同步查询。`get_column_names()` 提供结果列名，标量和图对象进入 `rows`。图对象还被提取到 `nodes` 和 `edges`，列表、结构体、映射、联合类型和递归关系会进一步解析。

概览使用 `CALL show_tables() RETURN name, type` 找到节点表和关系表，逐表统计。先建表、再写入、最后刷新概览，便于分辨“没有表”和“有表但没有记录”。

### 在同一个连接中验证回滚

沿用上面的测试库，在同一连接中逐条运行。第一次计数应为 1，回滚后应为 0。开始事务后，当前会话中的其他操作也可能进入该事务。请先完成提交或回滚，再继续操作画布或切换数据库。

```cypher
BEGIN TRANSACTION
CREATE (n:Person {id:99, name:'temporary'})
MATCH (n:Person {id:99}) RETURN count(*) AS total
ROLLBACK
MATCH (n:Person {id:99}) RETURN count(*) AS total
```

## 5、文件占用

打开同一个库时，应选择单个读写实例或多个只读实例。如果遇到 `Could not set lock on file`，先断开占用该库的连接，关闭其他读写程序后重试。请勿直接删除数据库文件或日志来解除占用。

---
- 上一篇：[02-neo4j.md](./02-neo4j.md)
- 下一篇：[04-kuzu.md](./04-kuzu.md)
- 返回索引：[docs/README.md](../README.md)
