# 三、验收与复测

> **对应代码** [前端测试](../../tests/)、[Web 服务测试](../../web/test/)、[浏览器测试](../../scripts/web-e2e.mjs)、[桌面集成测试](../../src-tauri/tests/)、[持续集成](../../.github/workflows/check.yml)
>
> **维护提示** 修改驱动、示例数据、查询模板或 UI 文案后，需同步检查下列预期和手册截图。

## 1、本次验证范围

2026 年 12 月在 Apple Silicon 的 macOS 上使用 OrbStack、Neo4j 5.26 Community、Chromium 和 Tauri WebView 完成验证。演示数据来自 [team.cypher](../../examples/team.cypher)。下表列出本地实测范围，方便在新环境对照检查。

| 入口 | 已验证的行为 | 预期 |
|---|---|---|
| [在线体验](https://xjfyt.github.io/AtlasGraph/) | 1360 和 390 像素宽度，本地和公网构建的查询、详情、分享链接重载、统计和搜索 | 访问项目子路径，只读取站点静态资源，无需请求数据库或服务端 API |
| 前端 | 标识符转义、带引号的字符串、超大整数、跨表 ID、去重、表格、CSV 和分类分享链接 | 属性保持类型，同端点的多条边可区分 |
| Web API | 两种模式、参数校验、无凭据与错误凭据、只读查询范围、结果条数、超时参数、错误信息、真实 Bolt 连接 | 共享接口拒绝自由查询，响应中不回传数据库密码 |
| Docker 演示 | 全新命名卷、初始化、再次启动、Web 与数据库探活 | 4 类节点共 9 个，4 类关系共 12 条，seed 退出码为 0 |
| Chromium 共享视图 | 选择 Person、重载分享链接、展开林夏、隐藏、搜索、深色、全屏、缩放布局、PNG/CSV/JSON、窄屏 | Person 有 3 人，林夏连出 3 条边，隐藏不改库 |
| Chromium 账号登录 | 投影、历史、创建课程与关系、编辑时长、按编号回查、删除、语法错误、退出 | 新增时 10 个节点和 13 条关系，清理后回到 9 和 12 |
| 桌面 Neo4j | 连接、切库失败后继续查询、负整数、空值、大整数、多批次、反向路径、显式列顺序、零行列名、读写与删除 | 451 行全部读取，反向路径保留实际边方向，查询中途失败能给出错误 |
| 桌面 Ladybug、Kuzu | 建表、节点和关系、内部 ID、平行关系、只读重开、缺失文件 | 编辑指定边不误改另一条。图投影可以跨语句访问，断开后可立即重开同一库。只读连接不存在的库不会新建文件 |
| Android | Android 17 平板浏览器触摸及 ARM64 签名 APK 直连、增删改查、导出、TLS 拒绝场景、断开 | 9 个节点和 12 条关系变成 11 和 13，清理后回到 9 和 12。见 [Android 实测说明](04-android.md) |
| 分发包 | 下载 GitHub Actions 产出的 Neo4j 版，检查 macOS ARM64 的 DMG、Linux x64 的 DEB 和 RPM、Windows x64 和 ARM64 的独立程序和安装向导 | DMG 内的 ICNS、Linux 的 128 像素图标、Windows 可执行文件中 6 种尺寸的图标与项目资源一致 |
| Web ZIP | 解压后构建 Docker 镜像，连接演示库，调用 `/healthz` 和 `/api/get_schema_stats` | 根目录的部署说明和两张配图可以打开，探活通过，统计为 9 个节点和 12 条关系 |

**测试环境与边界**

- 桌面和 Android 的 Neo4j 驱动固定为 `neo4rs 0.9.0-rc.12`，用于修复负数和反向路径解析。明确的 `RETURN` 投影保留列顺序，零行也可显示列名。通配符或复杂表达式无法推断时按首行的键排序，零行可能没有列名。详见 [Neo4j 引擎](../03-database-engines/02-neo4j.md)。
- 在 macOS ARM64 上使用匹配的动态引擎验证 Ladybug 和 Kuzu。另从源码静态构建 Ladybug 0.16.1 并复测。Kuzu 0.11.3 在 v0.2.0 完成了静态构建和 DMG 检查，v0.2.1 本地使用匹配的动态库运行回归测试。`neo4j,lbug` 和 `neo4j,kuzu` 两种组合各通过 12 项 Rust 测试，覆盖跨语句图投影和事务回滚。Kuzu 还执行了 PageRank、JSON、全文和向量检索。可按 [Kuzu 示例](../03-database-engines/04-kuzu.md) 复测。
- 浏览器测试包含窄屏、触摸和公网示例。Android 17 的 ARM64 平板还实测了 v0.2.0 至 v0.2.1 保留历史记录的覆盖升级。Android 实机与 APK 检查范围见 [Android 手册](04-android.md)。未在所有目标系统上逐一安装桌面包，未做生产并发、远程集群故障切换测试。

## 2、运行不依赖服务器的检查

安装 [构建环境](../02-getting-started/01-build.md)，进入项目根目录。Web 测试中依赖真实数据库的用例默认跳过。

```bash
npm ci
npm --prefix web ci
npm test
npm run test:web
npm run build
node scripts/app-icons.mjs --check
npx playwright install chromium --only-shell
npm run build:demo
npm run test:demo
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo test --locked --manifest-path src-tauri/Cargo.toml --no-default-features --features neo4j
```

要验证本地引擎，请准备相应的 C++ 工具链。下面两次构建分别测试，首次编译可能耗时较长。

```bash
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo test --locked --manifest-path src-tauri/Cargo.toml --no-default-features --features kuzu
```

## 3、运行隔离集成测试

只在专用测试目录和数据库运行。先按 [演示部署](02-web.md) 生成只含演示配置的 `.env`，确认没有其他数据或已导出的同名变量。以下示例只读取本机自行生成且可信的环境文件。测试会写入带标记的节点并尝试清理，意外中断后需手动核对。不要指向业务库。

```bash
docker compose -f compose.demo.yaml up -d --build --wait
npx playwright install chromium --only-shell
(
  set -a
  . ./.env
  set +a
  export ATLAS_TEST_NEO4J=1 NEO4J_USER=neo4j
  export NEO4J_PASSWORD="$DEMO_PASSWORD"
  export NEO4J_URI="bolt://127.0.0.1:${DEMO_BOLT_PORT:-17687}"
  export ATLAS_VIEWER_URL="http://127.0.0.1:${ATLAS_PORT:-18080}"
  npm run test:web &&
  npm run test:e2e &&
  cargo test --locked --manifest-path src-tauri/Cargo.toml --no-default-features --features neo4j --test neo4j -- --ignored
)
```

浏览器测试默认另起临时登录服务，使用 `npm run build` 的产物。若已经部署了指向同一测试库的登录服务，可在子 Shell 内设置 `ATLAS_LOGIN_URL` 指向其本机地址。设置 `ATLAS_SCREENSHOTS` 为新的本地目录，可保存各步骤的浏览器截图。不要把含有真实业务数据的截图放入文档。

需要同时测试切换 Neo4j 与 Ladybug 时，在同一子 Shell 内额外执行 `cargo test --locked --manifest-path src-tauri/Cargo.toml --test embedded -- --ignored`。

## 4、人工回归

1. 用桌面端连接同一个演示库，依次执行 `RETURN -1 AS value` 和 `MATCH p=(:Project)<-[:WORKS_ON]-(:Person) RETURN p`。检查数值为 -1，箭头仍然从人指向项目。
2. 使用 [手册第 15 至 19 步](01-manual.md) 写入测试课程、核对属性并删除。回到共享页面，重新查询并刷新概览。其他页面不会自动更新。
3. 提交有语法错误的查询，检查上次成功结果仍然可辨、编辑和导出暂停。重新执行有效查询后再导出。
4. 断开后打开新建的本地库，按手册第 21 至 25 步验证文件读写。最后关闭客户端，按需停止测试服务。

```bash
docker compose -f compose.demo.yaml down
```

普通停止保留数据卷。复用旧卷时沿用最初的密码。

---
- 上一篇：[Web 与 Docker 部署](02-web.md)
- 下一篇：[Android 实测说明](04-android.md)
- 返回索引：[文档索引](../README.md)
