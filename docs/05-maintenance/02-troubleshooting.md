# 二、常见问题与解决方案

> **对应代码** `web/server.mjs`、`web/database.mjs`、`src/hooks/`、`src-tauri/src/database/`
> **维护提示** 记录可复现的现象、排查顺序和恢复步骤。日志、截图及示例需隐藏凭据。

## 1、页面打不开或配置加载失败

### （1）先确认访问的端口

| 启动方式 | 默认页面 | 检查项 |
|----------|--------|-------|
| Docker Compose | `http://127.0.0.1:18080` | 容器状态、宿主机端口映射 |
| `npm run web:start` | `http://127.0.0.1:8080` | `web/` 依赖、`dist/` 构建产物、进程环境变量 |
| `npm run dev` | `http://localhost:1420` | Vite 需要另一个 Web 服务在 `127.0.0.1:8080` 接收 `/api` |
| `npm run app:dev` | 本机 Tauri 窗口 | Rust 编译日志与 `1420` 端口占用 |

### （2）区分进程、配置和数据库故障

以演示编排为例，在仓库根目录执行以下命令。若使用已有 Neo4j 部署，去掉 `-f compose.demo.yaml`，按实际端口调整 URL。

```bash
docker compose -f compose.demo.yaml ps -a
docker compose -f compose.demo.yaml logs --tail=60 atlasgraph
curl -fsS http://127.0.0.1:18080/healthz
curl -fsS http://127.0.0.1:18080/api/config
```

- `/healthz` 无响应时，先检查容器是否运行及端口是否映射。演示编排需等 Neo4j 健康且 `seed` 正常退出才启动页面。
- `/api/config` 应返回包含 `mode`、`database` 的 JSON。若返回 HTML，检查反向代理和路径转发，确保 `/api/` 也指向 Web 服务。
- 两项正常但数据库无法连接时，检查数据库目标地址、账户与密码。健康检查只验证 Web 进程。
- `viewer` 模式找不到 `NEO4J_PASSWORD` 时服务会拒绝启动。演示编排使用 `DEMO_PASSWORD`，已有数据卷的数据库密码不会随环境变量自动改变。

## 2、Neo4j 无法连接或写入失败

### （1）地址和数据库名

确认使用 Bolt 端口。默认桌面 URI 为 `bolt://localhost:7687`。演示库从宿主机访问时用 `bolt://127.0.0.1:17687`，从演示编排内部访问时用 `bolt://neo4j:7687`。容器内的 `localhost` 指向该容器自身。

桌面端使用可访问的业务库名。切库失败后仍保留原目标库，重试前检查数据库是否在线、账号是否有权访问。Web 端由管理员设置 `NEO4J_DATABASE`。

### （2）只读浏览和登录

只看到“关系网络、实体列表、标签统计”时，当前服务为只读模式。自定义查询和数据库编辑需要使用桌面端或由管理员部署 `login` 模式。通过局域网域名或 IP 访问登录页时需使用 HTTPS。HTTP 401 通常表示凭据无效，403 可能是操作不允许或数据库授权不足。

遇到唯一约束冲突时先按业务键查找原记录，再决定复用记录还是使用新的唯一值。写请求遇到网络中断时，先查询是否已经生效，避免重复创建。

## 3、嵌入式库无法打开或编辑

| 现象 | 处理方法 |
|------|----------|
| “只读路径不存在” | 确认路径与引擎，优先使用绝对路径。确需新建库时才改为读写模式 |
| `Could not set lock on file` | 断开其他占用同一数据库的连接。读写实例应独占文件 |
| 库初始化或验证失败 | 核对库格式、驱动版本、文件权限和完整备份，保留原文件排查 |
| 提示“新建库”或查不到表 | 在新库中先建节点表、关系表再写入，见 [Ladybug 示例](../03-database-engines/03-ladybug.md) |
| 缺少主键、属性名无效 | 创建时提供表定义要求的主键和类型，检查属性名是否与已有列一致 |
| 编辑关系缺少内部 ID | 重新执行 `MATCH (a)-[r]->(b) RETURN a,r,b,id(r) AS atlas_rel_id LIMIT 25` |

## 4、查询、画布和导出

### （1）Graph 空白但查询成功

先看 Table 和 RAW。聚合值及属性投影可以只返回行，不产生节点。要绘制关系，返回两个端点和关系对象。Neo4j 可试 `MATCH (a)-[r]->(b) RETURN a,r,b LIMIT 25`。如果库中只有节点，请使用 `MATCH (n) RETURN n LIMIT 25` 或点击“所有实体”。

### （2）节点挤在一起或布局不可选

“适应屏幕”会重新定位视口。要改变节点排列，切换为层次、环形或网格。超过 200 个节点时力导向会自动切换到网格。可先缩小结果集，再逐步展开邻居。

### （3）结果行数与概览不同

概览是数据库总量，查询返回的行数受匹配条件和 `LIMIT` 影响，画布会进一步去重。Web 显示“已达上限”时检查 `ATLAS_MAX_ROWS` 及单次查询返回的数据量。大列表即使只有一行也可能超过 4 MiB。减少返回字段，按稳定的排序键分批查询。

### （4）导出缺少数据或没有保存

PNG 导出需要图中有节点。CSV 与 JSON 只保存已加载结果，不会额外查询数据库。桌面端检查路径是否可写，浏览器端查看下载记录和权限。如果刚刚展开邻居或隐藏元素，请重新执行目标查询再导出原始结果行。

## 5、开发与构建

| 现象 | 检查项 |
|------|-------|
| Vite 或 Node 测试启动报错 | 使用 Node.js 26 LTS，分别运行 `npm ci` 与 `npm --prefix web ci` |
| `kuzu` 与 `lbug` 同时启用 | 编辑 `atlasConfig.features`，二选一。直接使用 Cargo 时记得加 `--no-default-features` |
| 本地引擎首次编译很慢 | 查看 CMake 编译日志，确认 C++ 工具链可用。仅验证 Neo4j 时可单独启用 `neo4j` |
| `cmake: command not found`、`link.exe` 缺失 | 按[环境准备与编译指南](../02-getting-started/01-build.md)安装平台依赖 |
| 修改页面后未刷新 | `npm run dev` 提供热更新，正式部署需重新构建前端或镜像。`npm run web:start` 读取已有的 `dist/` |
| 测试提示缺少 Chromium | 执行 `npx playwright install chromium`，再按[浏览器验收步骤](../04-modules/04-build-system/01-overview.md)准备独立演示库 |

---
- 上一篇：[01-coding-standards.md](./01-coding-standards.md)
- 下一篇：[03-roadmap.md](./03-roadmap.md)
- 返回索引：[docs/README.md](../README.md)
