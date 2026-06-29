# 二、常见问题与解决方案

> **对应代码**：`src/utils/dbUtils.ts`（friendlyDbError）、`src-tauri/src/database/mod.rs`（compile_error!）
> **维护提示**：发现新的常见问题时同步更新本文档。

## 1、编译问题

### （1）kuzu 与 lbug 符号冲突

**现象**：

```
[Atlas Config] 配置冲突：features 同时包含 "kuzu" 和 "lbug"。
```

或 Rust 编译时报 `compile_error!`。

**原因**：Ladybug 派生自 Kuzu，二者静态链接了同名 C/C++ 依赖（CRoaring、Parquet 等），无法在同一二进制中共存。

**解决**：修改 `package.json` 中的 `atlasConfig.features`，只保留其一：

```json
{ "atlasConfig": { "features": ["neo4j", "lbug"] } }  // 或 ["neo4j", "kuzu"]
```

### （2）首次编译耗时过长

**现象**：首次执行 `npm run app:dev` 编译时间超过 10 分钟。

**原因**：`lbug` / `kuzu` 包含大量 C++ 源码，需要 CMake 编译。

**解决**：耐心等待。后续编译会利用 CMakeCache 缓存，通常数十秒内完成。如编译中断导致缓存损坏：

```bash
cd src-tauri && cargo clean
```

### （3）CMake 未找到

**现象**：编译时报 `cmake: command not found` 或类似错误。

**解决**：

```bash
# macOS
brew install cmake ninja

# Windows
# 从 https://cmake.org/download/ 下载安装

# Linux
sudo apt install cmake ninja-build
```

### （4）Windows MSVC 工具链缺失

**现象**：编译时报 `linker "link.exe" not found` 或 `MSVC not found`。

**解决**：安装 Visual Studio Build Tools 2019+，勾选"使用 C++ 的桌面开发"。

## 2、连接问题

### （1）Neo4j 连接失败

**现象**：`Neo4j 连接失败: ...`

**排查步骤**：
1. 确认 Neo4j 服务已启动（`neo4j status`）
2. 检查 URI 格式是否正确（`neo4j://localhost:7687`）
3. 检查用户名密码是否正确
4. 检查防火墙是否放行 7687 端口

### （2）Ladybug 锁定错误

**现象**：`Could not set lock on file`

**原因**：Ladybug 不支持同时存在读写实例和其他实例。

**解决**：关闭所有占用该数据库的进程后重试。仅支持以下并发模式：
- 1 个读写实例
- 多个只读实例

### （3）Ladybug 验证失败

**现象**：`连接验证失败: ...`

**原因**：数据库文件可能已损坏，或路径指向非 Ladybug 格式的文件。

**解决**：尝试使用新的空路径连接（会自动创建新库）。

### （4）自动创建的空库无数据

**现象**：连接成功但查询返回空结果，顶部显示"新建库"。

**原因**：指定路径不存在时，应用自动创建了空数据库。

**解决**：先通过 Cypher 创建 Schema（NODE TABLE、REL TABLE），再导入数据。

## 3、查询问题

### （1）Cypher 语法错误

**现象**：`查询执行失败: ...`

**原因**：不同引擎的 Cypher 兼容性不同。Ladybug/Kuzu 仅支持 Cypher 子集。

**解决**：
- 使用标准 Cypher 语法
- 避免使用引擎特有扩展
- 检查错误消息中的具体位置

### （2）唯一约束冲突（Neo4j）

**现象**：翻译后的错误提示包含"数据库存在唯一约束"。

**原因**：尝试创建的节点与已有节点在唯一约束属性上冲突。

**解决**：使用不同的属性值，或先在 Neo4j 中移除唯一约束。

### （3）Ladybug 主键缺失

**现象**：`Ladybug 该 NODE TABLE 需要主键属性`

**原因**：CREATE 语句未提供主键属性。

**解决**：在 CREATE 语句中包含主键属性，如 `CREATE (n:Person {id: 1, name: "Alice"})`。

## 4、渲染问题

### （1）画布白屏

**现象**：Graph 视图一片空白。

**可能原因**：
- 查询返回空结果
- NVL 组件初始化失败
- 关系端点不在节点集合中（已被防御性过滤）

**排查**：
1. 切换到 RAW 视图查看是否有数据
2. 检查浏览器控制台是否有错误
3. 尝试执行简单查询 `MATCH (n) RETURN n LIMIT 5`

### （2）节点重叠

**现象**：大量节点堆积在一起。

**原因**：D3 力导向布局需要时间收敛，数据量大时初始布局可能不理想。

**解决**：
- 使用右下角"适应屏幕"按钮重新布局
- 缩小查询范围（减小 LIMIT）
- 等待布局算法收敛

### （3）导出 PNG 失败

**现象**：点击导出按钮后报错。

**可能原因**：
- NVL 组件尚未完成初始化
- 文件写入权限不足

**解决**：等待画布完全加载后再导出，确保选择的保存路径有写入权限。

## 5、前端开发问题

### （1）Vite HMR 不生效

**现象**：修改前端代码后页面未自动刷新。

**排查**：
1. 确认 Vite 开发服务器在 1420 端口运行
2. 检查 `vite.config.ts` 中 `watch.ignored` 是否排除了正确路径
3. 尝试手动刷新页面

### （2）TypeScript 类型错误

**现象**：`npm run build` 报类型错误。

**解决**：修复类型错误后重新构建。项目启用了 `strict` 模式，所有类型问题必须解决。

---
- 上一篇：[01-coding-standards.md](./01-coding-standards.md)
- 下一篇：[03-roadmap.md](./03-roadmap.md)
- 返回索引：[docs/README.md](../README.md)
