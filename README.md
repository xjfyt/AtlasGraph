# AtlasGraph

[**在线体验 ↗**](https://xjfyt.github.io/AtlasGraph/) · [GitHub Releases](https://github.com/xjfyt/AtlasGraph/releases/latest)

**知识图谱连接、可视化与编辑工具** · [English](README_EN.md) · [图文操作手册](docs/07-user-guide/01-manual.md) · [Docker 部署](docs/07-user-guide/02-web.md) · [Android](docs/07-user-guide/04-android.md) · [开发文档](docs/README.md) · [GitCode 镜像](https://gitcode.com/qq_29183811/AtlasGraph)

AtlasGraph 可以从一个节点出发，沿关系查找相邻实体，也可以执行 Cypher，查看图、数据表或 JSON。桌面客户端适合连接不同数据库和操作本地文件。Web 服务适合把一份 Neo4j 图谱分享给团队，或者让成员用自己的账号登录。

[**谁参与了星图项目？**](https://xjfyt.github.io/AtlasGraph/) 打开示例，点击橙色的「星图」，选择「展开邻居」。沿着指向项目的两条 `WORKS_ON` 关系，可以找到林夏和周明。示例在浏览器内运行，无需安装、注册或提供数据库地址。

[![在线体验中的团队图谱，人物、项目与技能之间用有向边连接](docs/07-user-guide/images/online.png)](https://xjfyt.github.io/AtlasGraph/)

## 选一个入口

| 入口 | 数据库 | 能做什么 |
|---|---|---|
| [在线体验](https://xjfyt.github.io/AtlasGraph/) | 内置团队样例 | 搜索、查看详情、探索关系、分享分类链接，数据只读 |
| 桌面客户端 | Neo4j、Ladybug 或 Kuzu | 远程连接、选择数据库、本地库读写或只读打开、查询和图形编辑 |
| Web · 共享浏览 | 服务器指定的 Neo4j | 免登录浏览、搜索、展开邻居、标签统计、分享分类链接和导出。服务端只执行预置查询 |
| Web · 账号登录 | 服务器指定的 Neo4j | 用各自账号执行 Cypher 和编辑，权限由数据库决定 |
| Android | [使用说明与实测范围](docs/07-user-guide/04-android.md) | 签名 APK 直连 Neo4j，提供 ARM64 和 x86_64。也可以用手机或平板浏览器打开 Web 版 |

## 用 Docker 打开第一张图

可以从 [Releases](https://github.com/xjfyt/AtlasGraph/releases/latest) 下载 `AtlasGraph-web_版本.zip` 并进入解压目录，跳过下面前两行。也可以直接克隆仓库。

在装有 Docker Compose 的电脑上打开终端。以下示例适用于 Bash 或 Zsh，使用独立 Neo4j 数据卷，首次构建会下载镜像和依赖。

```bash
git clone https://github.com/xjfyt/AtlasGraph.git
cd AtlasGraph
umask 077
test -f .env || printf 'DEMO_PASSWORD=%s\n' "$(openssl rand -hex 18)" > .env
docker compose -f compose.demo.yaml up -d --build --wait
```

打开 [http://127.0.0.1:18080/](http://127.0.0.1:18080/)。演示图谱有 **9 个节点和 12 条关系**。点击「Person」，选择「林夏」并展开邻居，就能看到她参与的项目、团队与技能。点击「分享」可复制当前分类链接。重启时沿用原来的 `.env`，已有环境文件需填写 `DEMO_PASSWORD`。

```bash
docker compose -f compose.demo.yaml ps -a
curl -fsS http://127.0.0.1:18080/healthz
# Stop the demo and retain its data
docker compose -f compose.demo.yaml down
```

接入已有 Neo4j 时使用 [compose.yaml](compose.yaml) 和 [.env.example](.env.example)，按 [部署手册](docs/07-user-guide/02-web.md) 设置地址、访问模式和 HTTPS。默认只监听本机。**共享页面能查看和下载可读数据**，请先脱敏并按需限制访问。不要用生产管理员账号提供共享查询。

## 运行桌面客户端

从 [Releases](https://github.com/xjfyt/AtlasGraph/releases) 选择与系统和数据库匹配的版本。见[下载、安装与校验](docs/07-user-guide/05-release.md)。只连接远程库时选 `neo4j`，使用本地数据库时按需选择 `lbug` 或 `kuzu`。

源码构建建议使用 Node.js 26 LTS、仓库指定的 Rust 1.100.1 和 [Tauri 系统依赖](docs/02-getting-started/01-build.md)。嵌入式引擎还需要 CMake、C++ 工具链和 Clang。

```bash
npm ci
npm run app:dev
# Build a distributable desktop app
npm run app:build
```

`package.json` 的 `atlasConfig.features` 默认是 `["neo4j","lbug"]`。只连接 Neo4j 可改为 `["neo4j"]`，使用 Kuzu 可改为 `["neo4j","kuzu"]`。Ladybug 与 Kuzu 的原生依赖存在符号冲突，需分别构建。安装包输出在 `src-tauri/target/release/bundle/`。

连接上面的演示库时，URI 为 `bolt://127.0.0.1:17687`，用户和数据库名都是 `neo4j`，密码为本机 `.env` 里的 `DEMO_PASSWORD`。在编辑器中按 Ctrl + Enter 或 ⌘ + Enter 执行。

```cypher
MATCH p=(:Person)-[:WORKS_ON]->(:Project {name:'星图'})
RETURN p
```

## 常用操作

- **探索**　按标签和关系类型取样，搜索实体，点击节点查看属性，右键展开或隐藏。布局有力导向、层次、环形和网格。
- **查询**　Graph 按身份合并节点和关系，Table 展示真实返回列和记录，RAW 用于核对 JSON。计数和标量结果会自动切到表格。
- **编辑**　用工具栏创建节点，按起点、终点的顺序创建关系。确认保存后写入数据库。隐藏只改画布，删除节点会同时删除关联关系。
- **导出**　支持 PNG、CSV 和 JSON。查询历史在桌面本地保存，Web 登录模式只存在当前页面内存里。
- **嵌入式库**　读写模式可创建新库。只读模式要求文件已存在。请先建表，编辑平行边时要查询 `id(r) AS atlas_rel_id`。

![创建 ATTENDS 关系并核对关系属性](docs/07-user-guide/images/created.png)

## 开发和复测

前端使用 React、TypeScript、Zustand 与 [Cytoscape.js](https://js.cytoscape.org/)。桌面端通过 Tauri 连接 Rust 驱动，Web 端使用 Node.js 和 Neo4j JavaScript 驱动，提供静态资源和同源 API。

```bash
npm ci
npm --prefix web ci
npm test
npm run test:web
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml --no-default-features --features neo4j
```

[完整测试与验收记录](docs/07-user-guide/03-verification.md) · [开发环境](docs/02-getting-started/01-build.md) · [架构](docs/01-overview/02-architecture.md) · [排障](docs/05-maintenance/02-troubleshooting.md) · [MIT 许可](LICENSE)
