[打开在线体验](https://xjfyt.github.io/AtlasGraph/) · [图文手册](https://github.com/xjfyt/AtlasGraph/blob/v0.2.0/docs/07-user-guide/01-manual.md) · [Android 使用说明](https://github.com/xjfyt/AtlasGraph/blob/v0.2.0/docs/07-user-guide/04-android.md) · [Docker 部署](https://github.com/xjfyt/AtlasGraph/blob/v0.2.0/docs/07-user-guide/02-web.md)

## v0.2.0 的主要变化

- 打开浏览器就能探索团队图谱。公开样例完全在浏览器中运行。要共享自己的 Neo4j，可用 Docker 部署免登录只读浏览，或让成员各自登录。
- Android 客户端直连 Neo4j，使用正式签名、按架构拆分的 APK 和统一的图谱图标。平板和手机支持触控操作。ARM64 签名包为 8.76 MiB，x86_64 为 9.70 MiB。
- 改进图、表格和 RAW 之间的切换，支持按实体搜索、查看详情、展开邻居、编辑、导出和分享分类链接。
- 修复 Neo4j 切库、负整数、反向路径的边方向及查询列顺序问题。本地库支持按 ID 精确编辑平行关系，并在本次连接中保留图投影。
- 补充桌面、Web、Android 操作截图、Cypher 练习和复测步骤。

## 选一个下载

首次连接 Neo4j，可直接按系统下载下列版本。

| 系统 | 推荐文件 |
|---|---|
| Windows | [x64 安装包](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/AtlasGraph-neo4j_0.2.0_x64-setup.exe) · [ARM64 安装包](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/AtlasGraph-neo4j_0.2.0_arm64-setup.exe) |
| macOS 13.3 及以上，Apple Silicon | [DMG](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/AtlasGraph-neo4j_0.2.0_aarch64.dmg) |
| Linux | [x64 DEB](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/AtlasGraph-neo4j_0.2.0_amd64.deb) · [ARM64 DEB](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/AtlasGraph-neo4j_0.2.0_arm64.deb) · 另有 RPM、AppImage |
| Android | [ARM64 手机和平板](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/AtlasGraph-neo4j_0.2.0_arm64-v8a.apk) · [x86_64 设备](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/AtlasGraph-neo4j_0.2.0_x86_64.apk) |
| Docker | [Web 部署文件与示例数据](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/AtlasGraph-web_0.2.0.zip)，解压后在项目目录中按部署手册配置 |

**需要本地库时**，在 Assets 中按文件名找 `lbug`（Ladybug）、`kuzu` 或组合版 `neo4j_lbug`、`neo4j_kuzu`。两种本地引擎需分别打包。Windows ARM64 和 Android 提供 Neo4j 版。Windows 另有 MSI 和 `standalone` 免安装版。

**安装前**，请用 [SHA256SUMS](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.0/SHA256SUMS) 核对下载。Windows 和 macOS 包未使用商业开发者证书签名或公证，请遵循设备的安装策略。Android 旧调试包与正式版签名不同，先备份查询，再卸载旧调试包。正式包的签名证书指纹见 Android 手册。
