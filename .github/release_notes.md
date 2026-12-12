[打开在线体验](https://xjfyt.github.io/AtlasGraph/) · [图文手册](https://github.com/xjfyt/AtlasGraph/blob/v0.2.1/docs/07-user-guide/01-manual.md) · [Android 使用说明](https://github.com/xjfyt/AtlasGraph/blob/v0.2.1/docs/07-user-guide/04-android.md) · [Docker 部署](https://github.com/xjfyt/AtlasGraph/blob/v0.2.1/docs/07-user-guide/02-web.md)

## v0.2.1 更新内容

- 桌面和 Android 客户端升级至 Tauri 2.13.0、Rust 1.100.1，配套更新文件对话框、文件系统和链接插件。
- 图谱前端升级至 React 19.3.1、Cytoscape.js 3.35.1、Vite 8.4.2 与 TypeScript 7.0.2。Web 镜像和自动化测试使用 Node.js 26 LTS。
- Ladybug 升至 0.16.1，使用与 0.15.3 相同的存储格式，从固定版本的源码编译。Kuzu 继续使用 0.11.3。打开重要数据前请保留独立备份。
- Android 提供 ARM64（9.58 MB）、x86_64（10.82 MB）独立签名包。同架构 v0.2.0 正式版可直接更新。在 Android 17 平板实测升级，原有历史记录保留，直连、查询、编辑、导出均通过。使用 API 37 编译，保持目标版本 API 36，保留既有局域网直连方式。若安装了早期调试包，请先保存重要查询并卸载调试包。
- Docker 演示库改用容器内 HTTP 查询检查就绪状态，避免每次探活都启动 Java 进程。
- Windows x64 内嵌引擎采用 Visual Studio 2022 工具链。发布流程支持恢复缺少文件的草稿。

**第一次使用**　[在线示例](https://xjfyt.github.io/AtlasGraph/) 可直接体验查询、展开和统计。连接自己的 Neo4j 可选桌面或 Android，也可以通过 Docker 部署团队共享浏览和账号登录服务。

## 选一个下载

首次连接 Neo4j，可直接按系统下载下列版本。

| 系统 | 推荐文件 |
|---|---|
| Windows | [x64 安装包](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/AtlasGraph-neo4j_0.2.1_x64-setup.exe) · [ARM64 安装包](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/AtlasGraph-neo4j_0.2.1_arm64-setup.exe) |
| macOS 13.3 及以上，Apple Silicon | [DMG](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/AtlasGraph-neo4j_0.2.1_aarch64.dmg) |
| Linux | [x64 DEB](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/AtlasGraph-neo4j_0.2.1_amd64.deb) · [ARM64 DEB](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/AtlasGraph-neo4j_0.2.1_arm64.deb) · 另有 RPM、AppImage |
| Android | [ARM64 手机和平板](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/AtlasGraph-neo4j_0.2.1_arm64-v8a.apk) · [x86_64 设备](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/AtlasGraph-neo4j_0.2.1_x86_64.apk) |
| Docker | [Web 部署文件与示例数据](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/AtlasGraph-web_0.2.1.zip)，解压后在项目目录中按部署手册配置 |

**需要本地库时**，在 Assets 中按文件名找 `lbug`（Ladybug）、`kuzu` 或组合版 `neo4j_lbug`、`neo4j_kuzu`。两种本地引擎需分别打包。Windows ARM64 和 Android 提供 Neo4j 版。Windows 另有 MSI 和 `standalone` 免安装版。

**安装前**，请用 [SHA256SUMS](https://github.com/xjfyt/AtlasGraph/releases/download/v0.2.1/SHA256SUMS) 核对下载。Windows 和 macOS 包未使用商业开发者证书签名或公证，请遵循设备的安装策略。Android 旧调试包与正式版签名不同，先备份查询，再卸载旧调试包。正式包的签名证书指纹见 Android 手册。
