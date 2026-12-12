# 四、Kuzu 本地嵌入式驱动

> **对应代码** `src-tauri/src/database/kuzu.rs`、`src-tauri/src/database/embedded.rs`、`src/components/engines/KuzuForm.tsx`
>
> **维护提示** Kuzu 版本、文件选择方式或共享驱动变化时同步更新本页。

## 1、选择包含 Kuzu 的桌面构建

若连接面板只有 Neo4j 和 Ladybug，请改用带 `kuzu` 标记的桌面包。源码构建时修改根目录 `package.json` 的 `atlasConfig.features`，例如以下组合。

```json
{
  "atlasConfig": {
    "features": ["neo4j", "kuzu"]
  }
}
```

执行 `npm run app:dev` 或 `npm run app:build`。使用 Cargo 单独检查时必须关闭包含 `lbug` 的默认特性。

```bash
cargo check --manifest-path src-tauri/Cargo.toml --no-default-features --features kuzu
```

## 2、连接和验证

1. 在桌面端选择 Kuzu。输入与当前 Kuzu 版本匹配的数据库路径，默认值为 `./data/db/graph.kuzu`。也可以点击文件按钮选择已有的 Kuzu 数据库文件。
2. 浏览已有数据时可勾选“以只读模式打开”。路径不存在时只读连接会失败。读写模式下才会尝试创建空库。
3. 连接后运行 `RETURN 1 AS ok`，Table 应显示一列 `ok`。再执行 `CALL show_tables() RETURN name, type` 检查表结构。
4. 空库可以按 [Ladybug 的建表示例](./03-ladybug.md)逐条创建 `Person`、`City` 和 `LIVES_IN`。不要把一个引擎的文件直接当成另一个引擎的库打开。

## 3、查询和编辑

Kuzu 和 Ladybug 共用 `embedded.rs`。`kuzu.rs` 读取 `kuzu_path` 和 `read_only`，然后调用共享的连接、查询、统计实现。嵌入式库里的节点标签和关系类型需要对应已定义的表，属性应符合列类型及主键约束。

查询关系时建议同时返回内部 ID，便于区分连接相同端点的同类型关系。

```cypher
MATCH (a)-[r]->(b)
RETURN a, r, b, id(r) AS atlas_rel_id
LIMIT 25
```

优先使用“图谱概览”中的关系入口，客户端会加入所需的 ID 列。若现有查询仅返回路径或没有可用的关系内部 ID，应重新查询后再编辑。遇到锁冲突时，先断开其他占用库文件的连接。

## 4、验证图算法、全文和向量检索

在 Kuzu 的空白测试库中以读写模式逐行运行。先用第一条命令确认已加载 `ALGO`、`FTS`、`JSON`、`VECTOR`。项目默认的 Kuzu 依赖启用了这四个扩展，来源应显示 `STATIC LINK`。

```cypher
CALL SHOW_LOADED_EXTENSIONS() RETURN *
CREATE NODE TABLE Article(id INT64, title STRING, embedding FLOAT[2], PRIMARY KEY(id))
CREATE REL TABLE CITES(FROM Article TO Article)
CREATE (a:Article {id:1, title:'graph networks', embedding:[1.0, 0.0]}), (b:Article {id:2, title:'search', embedding:[0.0, 1.0]}), (a)-[:CITES]->(b)
```

第一篇文章引用第二篇。在当前连接中创建名为 `papers` 的图投影，再计算 PageRank。结果应有两行，第二篇文章的排名分数更高。图投影属于当前连接，断开再打开后要重新执行第一行。表和已提交的数据会保留。

```cypher
CALL PROJECT_GRAPH('papers', ['Article'], ['CITES'])
CALL PAGE_RANK('papers') RETURN node.id AS id, rank ORDER BY id
```

接下来解析 JSON 数组，给文章标题建全文索引，再给二维向量建索引。数组长度应为 3，两种检索都应命中编号 1 的文章。建索引语句只需执行一次。

```cypher
RETURN json_array_length('[1,2,3]') AS len
CALL CREATE_FTS_INDEX('Article', 'fts', ['title'])
CALL QUERY_FTS_INDEX('Article', 'fts', 'graph') RETURN node.id AS id
CALL CREATE_VECTOR_INDEX('Article', 'vec', 'embedding')
CALL QUERY_VECTOR_INDEX('Article', 'vec', CAST([1.0, 0.0] AS FLOAT[2]), 1) RETURN node.id AS id
```

## 5、给驱动维护者

`embedded.rs` 根据编译特性把选中的 crate 作为 `engine` 导入。每个已连接的本地库由一个工作线程同时持有 `Database` 和借用它的 `Connection`。`with_connection` 将操作发送到该线程，按顺序执行。断开连接时等到文件锁释放才返回。

修改本地驱动后，分别执行两个引擎的测试。测试在临时目录建库，覆盖图投影、只读重开、文件锁释放和节点关系操作。Kuzu 测试还会执行本页的四类扩展查询。

```bash
cd src-tauri
cargo test --locked --no-default-features --features kuzu --test embedded
cargo test --locked --no-default-features --features lbug --test embedded
```

---
- 上一篇：[03-ladybug.md](./03-ladybug.md)
- 下一篇：[01-overview.md](../04-modules/01-overview.md)
- 返回索引：[docs/README.md](../README.md)
