# 二、用 Docker 部署 AtlasGraph Web

> **对应代码** [Dockerfile](../../Dockerfile)、[compose.yaml](../../compose.yaml)、[compose.demo.yaml](../../compose.demo.yaml)、[web/](../../web/)
>
> **维护提示** 调整服务参数、访问模式、默认端口或示例数据时，请同步更新本页及 [操作手册](01-manual.md)。

## 1、先决定谁可以看、谁可以改

| 使用场景 | 配置 | 访问者看到什么 |
|---|---|---|
| 免安装看样例 | [GitHub Pages](https://xjfyt.github.io/AtlasGraph/) | 在浏览器中读取公开样例，支持搜索、展开、切换布局和分享 |
| 在自己的电脑上体验 | 演示编排，默认 `viewer` | 9 个节点、12 条关系，可直接探索 |
| 在内网展示一个图谱 | 已有库编排，`viewer` | 免登录，只能运行服务端预置查询，可以搜索、展开、看属性和下载 |
| 成员分别执行 Cypher | 已有库编排，`login` | 使用各自的 Neo4j 账号，可做的操作取决于该账号权限 |
| 需要打开本机 Ladybug 或 Kuzu 文件 | 使用桌面客户端 | 读取本机文件，支持只读打开 |

公开体验构建使用 `npm run build:demo`，产物是 `dist-demo/`，默认站点路径为 `/AtlasGraph/`。其中只有示例数据，没有登录和数据库连接入口。可用 `npm run test:demo` 在本地验证。若使用其他站点路径，需同步调整 Vite 的 `--base` 与测试地址。

部署真实图谱时，浏览器只连接 AtlasGraph 同源服务。服务端从环境读取 Neo4j 地址，使用 Bolt 驱动访问数据库。不要把前端 `dist` 单独放到静态站点，也不要把数据库凭据写进 `VITE_*` 环境变量。

```text
浏览器 ── HTTPS ── 反向代理 ── AtlasGraph Web :8080 ── Bolt ── Neo4j
                                    ├─ /          前端页面
                                    ├─ /api/      配置和数据库操作
                                    └─ /healthz   进程探活
```

**只读仍然允许查看和导出数据。** 任何能访问 viewer 的人都有机会看到所连账号能读到的节点、关系、标签和属性。25 条样本上限不能用来保护其他记录。分享前先准备脱敏副本或专用只读账号，按需要在反向代理增加认证和访问范围限制。演示库使用初始化账号，只适合隔离练习。

## 2、从零启动独立演示库

使用 [Releases](https://github.com/xjfyt/AtlasGraph/releases/latest) 中的 `AtlasGraph-web_版本.zip` 时，先解压并进入包含 `compose.demo.yaml` 的目录，从下面的 `docker compose version` 开始。压缩包包含构建材料，首次启动需要联网下载依赖。

安装带 Compose v2 或以上版本的 Docker 环境。下列命令在 macOS、Linux 的 Bash 或 Zsh 中执行。Windows 可使用 WSL。macOS 也可以启动 OrbStack 后在终端执行。

```bash
git clone https://github.com/xjfyt/AtlasGraph.git
cd AtlasGraph
docker compose version
umask 077
test -f .env || printf 'DEMO_PASSWORD=%s\n' "$(openssl rand -hex 18)" > .env
docker compose -f compose.demo.yaml up -d --build --wait
docker compose -f compose.demo.yaml ps -a
```

已有 `.env` 时不会覆盖它。请在该文件补齐 `DEMO_PASSWORD`，首次启动后保留同一个密码。若环境中已经设过 `ATLAS_MODE`，检查其值是否为 `viewer`。演示库运行在命名卷 `demo-data`，`seed` 服务等待 Neo4j 可用后执行 [team.cypher](../../examples/team.cypher)。`seed` 显示 `Exited (0)` 就是成功。后续再次启动会按 `code` 合并并还原示例属性，练习时使用独立标签。

```bash
curl -fsS http://127.0.0.1:18080/healthz
curl -fsS http://127.0.0.1:18080/api/config
curl -fsS -X POST http://127.0.0.1:18080/api/get_schema_stats \
  -H 'Content-Type: application/json' -d '{}'
```

依次核对 `status=ok`、`mode=viewer`、`total_nodes=9` 和 `total_edges=12`。第一条只判断 Web 进程是否响应。第三条会实际访问 Neo4j。演示库还通过容器内部的 HTTP 接口登录并执行 `RETURN 1`，只有查询返回预期值时，Compose 才会启动 `seed`。它使用镜像自带的 `wget` 和 `jq`，无需向宿主机开放 7474 端口。打开 [本机演示](http://127.0.0.1:18080/) 后，页面应能显示关系网络。

![演示库中的四类实体与四种关系](images/overview.png)

在同一台电脑上运行桌面版，连接 `bolt://127.0.0.1:17687`，用户名和数据库名均为 `neo4j`，密码取自 `.env` 的 `DEMO_PASSWORD`。截图环境为避免端口冲突将 `ATLAS_PORT` 设置成了 `18085`、`DEMO_BOLT_PORT` 设置成了 `17688`。演示库的两个宿主机端口均默认只在本机开放。

要试用登录模式，可只重建 Web 容器。下面的模式覆盖只对这次命令生效。

```bash
ATLAS_MODE=login docker compose -f compose.demo.yaml up -d --no-deps --wait atlasgraph
```

强制刷新浏览器，输入演示账号和密码。练习结束后使用以下命令恢复共享模式。

```bash
ATLAS_MODE=viewer docker compose -f compose.demo.yaml up -d --no-deps --wait atlasgraph
```

## 3、接入已有 Neo4j

单独使用 [compose.yaml](../../compose.yaml)，它只启动 Web 服务，不创建数据库、不导入演示数据。若演示和正式环境使用同一份代码，为它们指定不同的 Compose 项目名、环境文件和端口。

```bash
umask 077
test -f .env.web || cp .env.example .env.web
```

编辑 `.env.web`。下面是以每位成员自己的账号登录的例子。将内网域名替换为容器能够访问的 Neo4j 地址。

```dotenv
ATLAS_MODE=login
ATLAS_BIND=127.0.0.1
ATLAS_PORT=18081
NEO4J_URI=bolt+s://graph.example.org:7687
NEO4J_DATABASE=neo4j
NEO4J_PASSWORD=
ATLAS_MAX_ROWS=1000
ATLAS_TIMEOUT_MS=15000
```

- Neo4j 在同一个 Docker 网络内时，可将 Web 服务加入该网络，再使用 `bolt://服务名:7687`。示例编排内为 `bolt://neo4j:7687`。
- Neo4j 在 macOS 宿主机时，可尝试 `bolt://host.docker.internal:7687`，确认数据库允许容器网段访问。Linux 原生 Docker 可能还要在服务下添加 `extra_hosts: ["host.docker.internal:host-gateway"]`。
- 远程服务按其证书和路由配置选择 URI。可参考 [Neo4j 官方驱动连接说明](https://neo4j.com/docs/javascript-manual/current/connect-advanced/)。`localhost` 在容器内指向该容器本身。
- 要展示共享图谱，改为 `ATLAS_MODE=viewer`，在文件里设置 `NEO4J_USER` 和 `NEO4J_PASSWORD`。使用可公开的数据副本，避免使用生产管理员账号。不要提交 `.env.web`。不要向他人发送带密码的 Compose 配置输出。

```bash
docker compose -p atlas-web --env-file .env.web up -d --build --wait
curl -fsS http://127.0.0.1:18081/api/config
docker compose -p atlas-web --env-file .env.web logs --tail 50 atlasgraph
```

打开 [登录页](http://127.0.0.1:18081/)，输入 Neo4j 账号，连接后执行 `RETURN 1 AS ok`。表格返回 1 才说明连接和查询链路都可用。

![独立登录界面，地址由管理员配置](images/login.png)

## 4、提供给其他人访问

在同一台宿主机上运行反向代理，给域名配置 DNS 和证书，示例 Caddyfile 将整个站点转给 Web 容器映射出的端口。已有内网网关可按同一原则转发。此域名仅作演示。

```caddyfile
graph.example.org {
    reverse_proxy 127.0.0.1:18081
}
```

使用站点根目录，保留 `/assets/`、`/api/` 路径，勿缓存 API 响应。`login` 模式的浏览器会通过 HTTP Basic 请求头按请求发送凭据，代理需要转发 `Authorization`，并避免记录请求头和请求正文。浏览器在非本机的普通 HTTP 下会拒绝登录。网关若也使用 Basic 认证会占用同一请求头，建议改用独立的会话认证。后端固定连接地址和默认数据库，真正的数据库授权由 Neo4j 执行。只给可信成员开放任意查询能力。

在 viewer 下点击一个标签或关系，再点击「分享」。链接里的 `#nodes=Person` 或 `#relationships=WORKS_ON` 表示要重新运行的分类查询。用另一个浏览器打开核对结果。链接不携带密码、搜索内容、展开状态或拖动坐标。若地址仍是 `127.0.0.1`，请先通过实际共享域名打开再复制。

## 5、参数和限制

| 参数 | 默认值 | 用途 |
|---|---|---|
| `ATLAS_MODE` | `viewer` | 仅接受 `viewer` 或 `login` |
| `ATLAS_BIND`、`ATLAS_PORT` | `127.0.0.1`、`18080` | 宿主机发布地址和端口 |
| `HOST`、`PORT` | 容器内 `0.0.0.0`、`8080` | Node 监听地址。直接运行默认绑定 `127.0.0.1` |
| `NEO4J_URI` | Compose 中 `bolt://neo4j:7687` | 已有库需要设为可达地址 |
| `NEO4J_DATABASE`、`NEO4J_USER` | `neo4j` | 目标库和共享账号 |
| `NEO4J_PASSWORD` | 空 | 共享模式必须提供，独立登录模式不使用 |
| `ATLAS_MAX_ROWS` | `1000` | 调整范围 1 至 10000。分类查询默认最多 25 条 |
| `ATLAS_TIMEOUT_MS` | `15000` | 事务超时毫秒数，范围 1 至 120000 |
| `DEMO_PASSWORD`、`DEMO_BOLT_PORT` | 必填、`17687` | 仅演示编排使用 |

Web 限制请求体为 128 KiB，结果行另有约 4 MiB 的序列化大小限制。返回条数上限只影响显示内容，**不能限制写入条数**。批量改动应先用查询确认范围并备份。不要依赖结果截断控制写入。大图从一个标签、单条路径和小 `LIMIT` 开始，避免一次聚合整库。

## 6、运维与排错

| 现象 | 先检查什么 |
|---|---|
| 页面能打开，提示 Neo4j 不可用 | 查看 `/api/config` 及 Web 日志，确认容器网络、数据库名、Bolt 端口、证书 |
| 共享模式启动即退出 | 检查 `NEO4J_PASSWORD` 是否为空。演示环境检查 `DEMO_PASSWORD` 是否与原始卷匹配 |
| `seed` 失败 | 查 `docker compose -f compose.demo.yaml logs neo4j seed`，核对密码和数据库健康状态 |
| 登录后没有编辑权限 | 先执行 `RETURN 1 AS ok`，再确认所用 Neo4j 账号是否有写权限 |
| 显示配置加载错误 | 检查反向代理是否把 `/api/config` 转到了 Web 服务，返回内容应为 JSON |
| 容器端口冲突 | 在环境文件里换一个 `ATLAS_PORT` 或 `DEMO_BOLT_PORT`，重新执行 `up -d` |
| 数据已修改但其他人页面没变 | 重新执行查询，并点击「刷新概览」。页面不实时订阅其他人的修改 |

升级前备份数据库和环境文件，记录当前提交，拉取新代码后重建 Web 服务。若需要回滚，从已验证的提交重新构建镜像，沿用相同的连接配置。以下命令在仓库根目录执行。

```bash
git rev-parse HEAD
git pull --ff-only
docker compose -p atlas-web --env-file .env.web up -d --build --wait
```

以下两条分别停止独立 Web 服务和演示环境，仅在需要停止时运行。

```bash
docker compose -p atlas-web --env-file .env.web down
docker compose -f compose.demo.yaml down
```

普通 `down` 保留命名卷。不要随意加 `-v`，它会删除演示数据卷。更换初始化环境变量不会修改已有卷中的密码。

---
- 上一篇：[使用与操作手册](01-manual.md)
- 下一篇：[验收与复测](03-verification.md)
- 返回索引：[文档索引](../README.md)
