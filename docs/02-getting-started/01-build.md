# 一、环境准备与编译指南

> **对应代码**：`rust-toolchain.toml`、`package.json`、`src-tauri/Cargo.toml`
> **维护提示**：环境要求变更时同步更新本文档。

## 1、按运行方式准备环境

| 目标 | 需要的环境 |
|------|------------|
| 运行 Docker 演示 | Docker 和 Compose，见 [Web 部署](../07-user-guide/02-web.md) |
| 开发 Web 端 | Node.js 与 npm、可访问的 Neo4j 服务 |
| 开发桌面端 | Node.js 与 npm、Rust、各平台 Tauri 构建依赖，嵌入式驱动还需要 CMake 与 C++ 工具链 |

### （1）Node.js

推荐使用 **Node.js 26 LTS**，与 Docker 构建镜像统一。如已安装 nvm，可在根目录运行 `nvm install` 和 `nvm use` 读取 `.nvmrc`。Node.js 24 也通过前端构建测试。升级后需重新运行 `npm ci` 和 `npm --prefix web ci`。

```bash
# 验证版本
node --version
npm --version
```

[下载 Node.js](https://nodejs.org/)

### （2）Rust 与 Cargo（仅桌面端）

项目固定使用 Rust **1.100.1**（见 `rust-toolchain.toml`）。安装 rustup 后会自动拉取指定版本：

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# 验证版本
rustc --version   # 应为 1.100.1
cargo --version
```

> **提示**：`rust-toolchain.toml` 中指定了 `components = ["clippy", "rustfmt"]`，首次编译时 rustup 会自动安装这些组件。

### （3）CMake 与 Ninja

当启用 `lbug` 或 `kuzu` 特性时，底层 C++ 依赖需要 CMake 进行编译。Ninja 为可选构建工具。仅编译 Neo4j 版本可跳过嵌入式引擎的 C++ 依赖。

```bash
cmake --version
# 如未安装：
# macOS: brew install cmake ninja
# Windows: 从 https://cmake.org/download/ 下载安装
# Linux: sudo apt install cmake ninja-build
```

## 2、macOS 系统配置

### （1）操作系统要求

`src-tauri/tauri.conf.json` 将 macOS 安装包的最低版本设为 **13.3**。

### （2）Command Line Tools

```bash
xcode-select --install
brew install cmake ninja
```

### （3）架构说明

项目同时支持 Apple Silicon (arm64) 和 Intel (x86_64) 架构。Tauri 会自动检测当前架构并编译对应目标。

## 3、Windows 系统配置

### （1）WebView2 运行时

请检查 [WebView2 运行时](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) 是否可用，缺失时安装。

### （2）Visual Studio Build Tools

使用 MSVC 目标的 Rust 工具链并安装 Visual Studio Build Tools。

1. 下载 [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/)
2. 在安装界面勾选 **"使用 C++ 的桌面开发" (Desktop development with C++)**
3. 确认右侧组件面板包含 **Windows 10 SDK**（或 Windows 11 SDK）

### （3）环境变量

确保 MSVC 工具链在 PATH 中。通常安装 VS Build Tools 后会自动配置。如遇编译错误，可通过 "x64 Native Tools Command Prompt" 启动终端。

## 4、Linux 系统配置

```bash
# Debian/Ubuntu
sudo apt update
sudo apt install -y \
  libwebkit2gtk-4.1-dev \
  build-essential \
  curl \
  wget \
  file \
  libxdo-dev \
  libssl-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  cmake \
  ninja-build clang libclang-dev xdg-utils
```

## 5、拉取代码并安装依赖

```bash
git clone https://github.com/xjfyt/AtlasGraph.git
cd AtlasGraph
npm ci
npm run build
```

`npm run build` 先检查 TypeScript 类型，再将前端构建到 `dist/`。要运行 Web 服务还需在仓库根目录执行 `npm --prefix web ci`，启动方法见[运行与部署](./02-run-and-deploy.md)。

## 6、桌面端首次编译

```bash
npm run app:dev
```

默认配置会编译 Neo4j 和 Ladybug。首次编译嵌入式依赖时会调用 CMake，请查看终端中的编译进度。窗口打开后检查左侧是否显示对应引擎。若仅需验证 Neo4j 代码，可在仓库根目录单独运行以下命令，它不会启动窗口。

```bash
cargo check --manifest-path src-tauri/Cargo.toml --no-default-features --features neo4j
```

切换数据库构建组合见 [Feature Flags](../04-modules/04-build-system/02-feature-flags.md)。

---
- 上一篇：[03-tech-stack.md](../01-overview/03-tech-stack.md)
- 下一篇：[02-run-and-deploy.md](./02-run-and-deploy.md)
- 返回索引：[docs/README.md](../README.md)
