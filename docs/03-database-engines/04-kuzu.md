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

## 4、给驱动维护者

`embedded.rs` 根据编译特性把选中的 crate 作为 `engine` 导入。同步操作由 `spawn_blocking` 调度，`with_connection` 在工作线程内获取对应库的锁。更改值转换、内部 ID 或统计逻辑后，请分别编译两个引擎并运行对应测试，避免一个特性的代码变更破坏另一种构建。

---
- 上一篇：[03-ladybug.md](./03-ladybug.md)
- 下一篇：[01-overview.md](../04-modules/01-overview.md)
- 返回索引：[docs/README.md](../README.md)
