# 四、在 Android 手机上和平板上使用 AtlasGraph

> **对应代码**　[Android 配置](../../src-tauri/tauri.android.conf.json)、[证书校验组件配置](../../scripts/prepare-android.mjs)、[图谱画布](../../src/components/GraphCanvas.tsx)
>
> **维护提示**　更新移动端布局、演示端口或应用标识时，请同步验证本页。

分享一个图谱给同事看，优先选择 **浏览器**。需要直接连接自己的 Neo4j、编写 Cypher 时，可尝试 **Android 客户端**。两种方式可以连接同一份演示数据，但权限和连接地址不同。

| 验证对象 | 已验证范围 |
|---|---|
| Android 17 平板 · Edge | 真机打开本地 Docker 演示，拖动节点、查看详情、展开邻居和标签统计通过。 |
| 手机浏览器 | 在 Chromium 触屏模拟中复测了 320、390、760、820 像素宽度，覆盖分享、查看详情和表格切换。 |
| Android 17 平板 · 原生 ARM64 调试包 | APK 构建、验签和安装通过。真机直连 Neo4j，验证了触摸拖动、属性详情、展开邻居、Cypher 查询、表格切换和断开连接。 |

## 1、通过浏览器打开共享图谱

团队成员只需在浏览器中打开管理员提供的 HTTPS 地址。共享服务采用 `viewer` 模式时自动连接指定的 Neo4j 库。浏览器不会收到数据库密码。能打开站点的人都能查看、搜索和下载图谱数据，涉及内部数据时应由管理员设置访问控制。

![Android 平板上的关系网络，已手动拖动节点以分开连线](./images/android-web.png)

1. 点 **关系网络** 查看有向边，箭头指向关系的终点。用单指拖动节点，在空白处拖动画布。双指捏合可缩放。右下角的 **适应屏幕** 能找回移出视口的节点。
2. 点 **实体列表**，选择 **林夏**。详情里能看到 `Person` 标签和 `role` 属性。点 **展开邻居**，观察林夏加入的图谱组、参与的星图项目和熟悉的 Cypher。
3. 点 **标签统计**，结果自动切换到 **Table**。示例库有 3 个 Person、3 个 Skill、2 个 Project 和 1 个 Team。再点 **RAW** 可查看原始 JSON 数据。
4. 窄屏上点击左边的数据库图标打开概览。点一个标签执行查询后，侧栏自动收起。显示内容较多时可以横屏查看。
5. 选择一个标签或关系后点 **分享**，可将当前分类链接发送给有权访问同一服务的同事。搜索词、选中节点和手动调整的布局不会随链接保存。USB 调试使用的 `127.0.0.1` 链接只适用于本机。

![触摸标签统计后，结果自动显示为四行表格](./images/android-stats.png)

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

## 3、构建 Android 客户端（实验性）

当前构建针对 ARM64，使用 Tauri 的 Android WebView 展示和桌面版相同的操作界面，由设备上的 Rust 程序直接连接 Neo4j。此配置不编译 Ladybug 或 Kuzu，也不依赖 AtlasGraph Web 服务。若只需要浏览共享图谱，可以省略下列步骤。

在开发电脑上准备项目的 [基础构建环境](../02-getting-started/01-build.md)，再安装 JDK 17 和 Android SDK。使用 Android Studio 的 SDK Manager 安装 Platform-Tools、Android SDK Platform 36、Build-Tools 34.0.0 和 35.0.0、NDK 29.0.14206865。下例适用于 macOS 的 Bash 或 Zsh，按安装位置修改 SDK 目录。

```bash
export JAVA_HOME="$(/usr/libexec/java_home -v 17)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export NDK_HOME="$ANDROID_HOME/ndk/29.0.14206865"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

# 在项目根目录执行
npm ci
rustup target add aarch64-linux-android
npm run tauri -- android init --ci --skip-targets-install
node scripts/prepare-android.mjs
npm run tauri -- android build --apk --target aarch64 --debug --features neo4j -- --no-default-features
```

首次初始化后会生成 `src-tauri/gen/android/`。准备脚本从锁定的 Rust 依赖中复制 Android 证书校验组件，重复执行不会重复添加 Gradle 配置。重新生成 Android 项目或升级相关依赖后，请再运行该脚本。普通代码改动后只需重新构建。末尾的 `--no-default-features` 会传给 Cargo，避免带入桌面默认的嵌入式引擎。

构建命令会输出 APK 路径。虽然生成的文件名中有 `universal`，本次只编译了 `arm64-v8a` 架构。该包使用本地调试签名并允许调试 WebView，仅供开发测试。不要向用户分发调试包或将签名密钥提交到仓库。

## 4、用客户端连接同一份演示库

用已经授权的 USB 设备测试时，可将手机的 `17688` 端口转发到电脑上的 Neo4j。请先核对目标设备和包名，避免覆盖已有安装。运行安装命令后，留意平板上的确认提示。安装成功时，终端显示 `Success`。

```bash
adb -d shell pm list packages com.xjfyt.atlasgraph
# 仅在上一行没有输出时安装。-R 会拒绝覆盖已安装的同名应用
adb -d install -R --no-incremental src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
adb -d reverse --no-rebind tcp:17688 tcp:17688
adb -d shell am start -n com.xjfyt.atlasgraph/.MainActivity
```

若安装命令返回 `INSTALL_FAILED_USER_RESTRICTED`，请先停止操作。由设备所有者确认是否允许安装测试包。受管理的设备请遵守组织规定，也可以直接使用第 1 节的浏览器方案。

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

连接远程数据库时，请改用设备可访问且具备受信任证书的 Neo4j 地址，如 `bolt+s://graph.example.org:7687`。无需 USB 端口转发。不要为方便测试将演示库的 Bolt 端口直接发布到公网。

---

- [返回操作手册](01-manual.md)
- [返回文档索引](../README.md)
