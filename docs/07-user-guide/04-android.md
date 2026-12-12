# 四、在 Android 手机上和平板上使用 AtlasGraph

> **对应代码**　[Android 配置](../../src-tauri/tauri.android.conf.json)、[证书校验组件配置](../../scripts/prepare-android.mjs)、[图谱画布](../../src/components/GraphCanvas.tsx)
>
> **维护提示**　更新移动端布局、演示端口或应用标识时，请同步验证本页。

想快速体验，可以用手机打开 [公开样例](https://xjfyt.github.io/AtlasGraph/)。查看团队真实数据时，请使用管理员提供的 Web 地址。需要直连自己的 Neo4j、执行 Cypher 或编辑数据时，请安装 Android 客户端。应用标识为 `com.xjfyt.atlasgraph`，仅提供 64 位版本。客户端不内置数据库服务。

| 入口 | 连接方式 | 适合的操作 |
|---|---|---|
| 在线体验 | 直接打开示例网址 | 无需账号，阅读公开团队样例 |
| Web | 浏览器连接 HTTPS 服务 | 浏览管理员分享的图谱，或按站点设置登录 |
| 签名 APK | 直接连接 Neo4j 的 Bolt 地址 | 查询、查看关系与属性、按账号权限修改数据库 |

## 1、通过浏览器打开共享图谱

团队成员只需在浏览器中打开管理员提供的 HTTPS 地址。共享服务采用 `viewer` 模式时自动连接指定的 Neo4j 库。浏览器不会收到数据库密码。能打开站点的人都能查看、搜索和下载图谱数据，涉及内部数据时应由管理员设置访问控制。

![Android 平板上的关系网络，已手动拖动节点以分开连线](./images/android-web.png)

1. 点 **关系网络** 查看有向边，箭头指向关系的终点。用单指拖动节点，在空白处拖动画布。双指捏合可缩放。右下角的 **适应屏幕** 能找回移出视口的节点。
2. 点 **实体列表**，选择 **林夏**。详情里能看到 `Person` 标签和 `role` 属性。点 **展开邻居**，观察林夏加入的图谱组、参与的星图项目和熟悉的 Cypher。
3. 点 **标签统计**，结果自动切换到 **Table**。示例库有 3 个 Person、3 个 Skill、2 个 Project 和 1 个 Team。再点 **RAW** 可查看原始 JSON 数据。
4. 窄屏上点击左边的数据库图标打开概览。点一个标签执行查询后，侧栏自动收起。显示内容较多时可以横屏查看。
5. 选择一个标签或关系后点 **分享**，可将当前分类链接发送给有权访问同一服务的同事。搜索词、选中节点和手动调整的布局不会随链接保存。USB 调试使用的 `127.0.0.1` 链接只适用于本机。

![触摸标签统计后，结果自动显示为四行表格](./images/android-stats.png)

手机竖屏时，在线体验会把团队、成员、项目和技能从左向右排列。点左上角的侧栏按钮可以切换标签。搜索「星图」，选择结果并展开邻居，能看到两位成员和项目使用的技能。

![手机竖屏打开公开样例，节点按屏幕方向排列](images/online-mobile.png)

## 2、用 USB 调试本地 Docker 演示

若电脑上的服务只监听 `127.0.0.1`，安卓设备直接访问这个地址会连接设备自身。下面用 ADB 将设备端口转发到电脑，适用于已启用 USB 调试、已授权此电脑的测试设备。团队日常访问无需 USB 调试。

本例假设已按 [Docker 演示步骤](02-web.md) 启动服务。实测时，电脑侧的 Web 端口为 `18085`，Bolt 端口为 `17688`。使用演示配置的默认端口时，把下面健康检查的端口换成 `18080`，把两条 `adb reverse` 命令的**最后一个端口**分别换成 `18080` 和 `17687`，设备上的地址保持不变。以下命令默认只连接了一台 USB 设备。

```bash
adb devices
curl -fsS http://127.0.0.1:18085/healthz
adb -d reverse --no-rebind tcp:18085 tcp:18085
adb -d shell am start -a android.intent.action.VIEW -d http://127.0.0.1:18085/
```

设备列表应显示 `device`，健康检查应返回 `{"status":"ok"}`。若浏览器提示连接失败，先在电脑上确认同一个地址可以打开，再运行 `adb -d reverse --list` 核对转发。若设备端口已占用，换一个空闲端口，并调整手机浏览器中的地址。

测试结束后，只移除本次建立的映射。

```bash
adb -d reverse --remove tcp:18085
```

## 3、选择和安装正式 APK

打开 [GitHub Releases](https://github.com/xjfyt/AtlasGraph/releases/latest)，选择 **Assets**。安装前按[发布手册](05-release.md)校验文件。Android 7.0（API 24）及以上还需设备和系统支持相应 64 位架构。建议保持 Android System WebView 为更新版本。

| 系统 ABI | v0.2.1 的下载文件 | 签名后体积 |
|---|---|---|
| `arm64-v8a`，常见手机、平板 | `AtlasGraph-neo4j_0.2.1_arm64-v8a.apk` | 9,580,514 字节（9.14 MiB） |
| `x86_64`，部分模拟器和 Intel 设备 | `AtlasGraph-neo4j_0.2.1_x86_64.apk` | 10,817,503 字节（10.32 MiB） |

**体积对比**　同一台 ARM64 平板所用的旧调试 APK 为 157,045,329 字节，与它相比，v0.2.1 的 ARM64 包缩小了 93.90%。上一个正式版 v0.2.0 的 ARM64 包为 9,185,606 字节。两版使用同一签名，升级编号从 2000 增至 2001。这是下载文件的大小，系统安装后还会产生数据和缓存。旧调试包本身也只含 ARM64，主要差异来自发布模式去掉了原生调试符号，另有 R8 优化和资源压缩。

1. 从设备的下载目录打开对应 APK。按系统提示确认来源和应用名称。在受管设备上请遵守组织策略，无法安装时可直接使用浏览器。
2. **从旧调试版迁移**时，请先把需要保留的查询复制到安全位置。调试版与正式版签名不同，卸载旧应用会清除本机记录，但不会删除 Neo4j 的数据库。使用相同签名和更高版本升级正式包时可直接更新。
3. 打开 AtlasGraph。启动器显示与 [项目图标](../../public/favicon.png) 一致的蓝绿色图谱。若安装后仍显示旧图标，请在系统应用信息中核对应用标识、版本和图标。
4. 如有 Android SDK，可在电脑上检查设备架构和下载包签名。请核对的是签名**证书** SHA-256，它与每个版本下载文件的 SHA-256 含义不同。

```bash
adb -d shell getprop ro.product.cpu.abilist
apksigner verify --verbose --print-certs AtlasGraph-neo4j_0.2.1_arm64-v8a.apk
```

正式签名证书的 SHA-256 指纹如下，比较时可忽略冒号和大小写。

```text
4C:3E:E5:39:D7:54:F7:33:84:BF:32:06:C1:90:0C:78:D0:98:92:43:C3:A4:15:9B:F0:E5:24:70:F3:FC:84:CC
```

## 4、用客户端连接同一份演示库

如果团队已有数据库，直接填写管理员提供的地址，如 `bolt+s://graph.example.org:7687`，无需 USB 转发。浏览器使用的 `https://` 地址、Neo4j Browser 的 `7474` 端口和 Bolt 连接端口用途不同。

测试电脑上的隔离演示库时，按第 2 节的端口说明执行下列命令。若使用默认 Compose 设置，把右侧端口改为 `17687`。手机上的 URI 一律填写设备侧端口。

```bash
adb -d reverse --no-rebind tcp:17688 tcp:17688
adb -d shell am start -n com.xjfyt.atlasgraph/.MainActivity
```

1. 在 **查询与连接** 中填写 `bolt://127.0.0.1:17688`，用户名和数据库名均为 `neo4j`，密码取自演示库 `.env` 中的 `DEMO_PASSWORD`。
2. 点 **连接**，检查左侧图谱概览。演示库应有 9 个节点、12 条关系。这里使用数据库账号自身的权限，Web 端的 `viewer` 限制不会应用到直接连接。只需查看时应使用专用只读账号。
3. 轻触 **林夏**，右侧详情会显示 `Person` 标签和 `role` 属性，角色为「数据工程师」。点 **展开邻居**，再用单指拖动节点分开重叠的连线。下图是 Android 17 平板上整理布局并重新选中林夏后的画面。

![Android 原生客户端直连 Neo4j，选中林夏后右侧显示节点属性](./images/android-native.png)

4. 在查询框输入下列语句，点右侧运行按钮。结果自动切换到 **Table**。在演示库实测返回 1 行，`total` 为 `3`。此时状态栏显示 0 个节点、0 条关系，因为查询只返回一个数字。

```cypher
MATCH (n:Person) RETURN count(n) AS total
```

5. 点概览里的 **所有关系**，画布恢复为 9 个节点、12 条关系。测试结束后点 **断开**，确认状态变为「未连接」，再移除本次转发。

```bash
adb -d reverse --remove tcp:17688
```

### Android 17 平板实测

**v0.2.1 覆盖升级**　同一台 ARM64 平板从 v0.2.0 直接升级，应用的首次安装时间未变，历史面板保留了升级前的测试查询。通过 USB 直连 Neo4j 后，查询得到 9 个节点、12 条关系，`Person` 计数为 3。用一条 Cypher 创建、修改并删除临时节点，随后在电脑上独立查询，确认测试记录为 0。再次导出的 CSV 有 3 列、12 条记录，JSON 包含 9 个节点和 12 条关系，PNG 为 2800 × 2400 像素。断开后密码框已清空。

**v0.2.0 完整验证**　以下结果来自真实 ARM64 平板、v0.2.0 正式签名包和两套隔离的 Neo4j 5.26 演示库。设备与电脑之间使用 USB 端口转发。x86_64 包通过了构建、签名和对齐检查，本轮没有对应的真机。

| 验证 | 预期及实际结果 |
|---|---|
| 读写与回查 | 用 Cypher 创建两个临时节点和一条关系，查询并修改关系属性。电脑独立复查节点数从 9 变成 11，关系数从 12 变成 13。删除测试数据后恢复为 9 和 12 |
| 保存文件 | 选择「所有关系」，用画布图片按钮和结果区文件按钮导出。在系统文件选择器中选择保存位置。回读 CSV 有 `a`、`r`、`b` 三列和 12 条记录，JSON 有 9 个节点、12 条关系，PNG 实测为 2800 × 2400 像素，尺寸随画布而变 |
| 证书验证 | 在强制加密且使用自签名证书的专用库上，明文连接被拒绝，`bolt+s` 因 `UnknownIssuer` 被拒绝。驱动自动重试后约一分钟显示错误，期间无需重复点连接 |
| 隔离连接验证 | 自签名测试库显式使用 `bolt+ssc` 后查询和导出成功。此模式跳过服务器证书校验，仅用于隔离测试。未测试公网可信证书或生产集群 |

## 5、常见问题

| 现象 | 排查步骤 |
|---|---|
| 安装包与设备不兼容 | 核对 ABI、Android 版本和系统是否允许第三方安装。`INSTALL_FAILED_USER_RESTRICTED` 需要设备所有者或管理员处理 |
| 连接超时 | 检查是否把手机自身的 `127.0.0.1` 当成电脑地址，检查 `adb reverse --list` 或专网连通性 |
| 加密连接验证失败 | 核对主机名、证书链和设备时间。使用受信任的证书及 `bolt+s`。不要把服务器验证关闭作为常规解决方案 |
| Web 能看，APK 无法登录 | Web 共享入口由服务端持有凭据。直连需有个人数据库账号和到 Bolt 端口的网络权限 |
| 查询返回一行但图里没有节点 | 计数或字符串等标量会进入 Table。返回节点、关系或路径后切到 Graph |

生产连接使用可信网络和受信任证书。不要将本地演示库的 Bolt 端口直接公开到互联网。

## 6、从源码构建和验证

先安装 [桌面开发环境](../02-getting-started/01-build.md)，再安装 JDK 17、Android SDK Platform 36 和 37.0、Platform-Tools、Build-Tools 36.0.0 和 37.0.0、NDK 29.0.14206865。下例适用于 macOS，按安装位置调整 SDK 目录。

```bash
export JAVA_HOME="$(/usr/libexec/java_home -v 17)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export NDK_HOME="$ANDROID_HOME/ndk/29.0.14206865"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/build-tools/37.0.0:$PATH"
npm ci
rustup target add aarch64-linux-android x86_64-linux-android
npm run tauri -- android init --ci --skip-targets-install
node scripts/prepare-android.mjs
npm run tauri -- android build --ci --apk --split-per-abi --target aarch64 x86_64 --features neo4j -- --no-default-features
```

v0.2.1 使用 API 37 编译，最低支持 API 24，目标版本仍为 API 36。根据 [Android 局域网访问规则](https://developer.android.com/privacy-and-security/local-network-permission)，目标版本达到 API 37 的应用通过 TCP 连接局域网设备时需要申请运行时权限。下一次提升目标版本前，需先实现按需授权，并用同一 Wi-Fi 下的 Neo4j 验证允许和拒绝两种情形。USB 端口转发无法覆盖这项检查。

准备脚本把与 Rust 依赖匹配的证书校验组件、标准图标与圆形图标同步到生成项目，并启用 R8 及资源压缩。重新初始化 Android 或升级相关依赖后请再运行。发布构建只带 Neo4j，按 ABI 分包，Rust 开启 LTO 并去掉调试符号。开发调试时可加 `--debug`，请勿把调试包作为正式版本分发。

```bash
for arch in arm64 x86_64; do
  node tests/android-release.mjs src-tauri/gen/android/app/build/outputs/apk/"$arch"/release/*.apk
done
```

本检查覆盖应用标识、版本号和升级编号、编译与目标 SDK、网络权限、非调试配置、单一 ABI、原生库符号以及 [16 KiB ZIP 和 ELF 对齐](https://developer.android.com/guide/practices/page-sizes)。对齐检查不能代替在 16 KiB 系统上运行。

官方维护者在本地配置 `ANDROID_KEYSTORE` 和 `ANDROID_PASSWORD_FILE`，分别指向仓库外的密钥库和受保护的密码文件，密钥别名为 `atlasgraph`。用 `bash scripts/sign-android.sh "$APK_DIR"` 签署两个文件，输出目录须为绝对路径。若从隔离的构建副本签名，可将其 `app/build/outputs/apk` 的绝对路径作为第二个参数。脚本会用 [apksigner](https://developer.android.com/tools/apksigner) 校验签名并比对上方项目证书。私钥及密码需分开备份，禁止提交或打包。自行分发的派生版本请使用自己的应用标识和签名。

---

- [验收与复测](03-verification.md)
- [下载、安装与发布](05-release.md)
- [返回操作手册](01-manual.md)
- [返回文档索引](../README.md)
