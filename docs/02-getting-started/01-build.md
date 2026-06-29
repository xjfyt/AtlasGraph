# 一、环境准备与编译指南

> **对应代码**：`rust-toolchain.toml`、`package.json`、`src-tauri/Cargo.toml`
> **维护提示**：环境要求变更时同步更新本文档。

## 1、跨平台通用环境

### （1）Node.js

版本需不低于 **v18.0.0**（推荐使用 LTS 版本）。

```bash
# 验证版本
node --version   # 应 >= v18.0.0
npm --version
```

[下载 Node.js](https://nodejs.org/)

### （2）Rust 与 Cargo

项目固定使用 Rust **1.95.0**（见 `rust-toolchain.toml`）。安装 rustup 后会自动拉取指定版本：

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# 验证版本
rustc --version   # 应为 1.95.0
cargo --version
```

> **提示**：`rust-toolchain.toml` 中指定了 `components = ["clippy", "rustfmt"]`，首次编译时 rustup 会自动安装这些组件。

### （3）CMake 与 Ninja

当启用 `lbug` 或 `kuzu` 特性时，底层 C++ 依赖需要 CMake 进行编译。要求版本不低于 **3.20.0**。

```bash
cmake --version
# 如未安装：
# macOS: brew install cmake ninja
# Windows: 从 https://cmake.org/download/ 下载安装
# Linux: sudo apt install cmake ninja-build
```

## 2、macOS 系统配置

### （1）操作系统要求

最低 **macOS 13.3 (Ventura)**，以支持底层 C++17 特性（如 `std::to_chars`）。

### （2）Command Line Tools

```bash
xcode-select --install
brew install cmake ninja
```

### （3）架构说明

项目同时支持 Apple Silicon (arm64) 和 Intel (x86_64) 架构。Tauri 会自动检测当前架构并编译对应目标。

## 3、Windows 系统配置

### （1）WebView2 运行时

Windows 10 需要安装 [WebView2 运行时](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)。Windows 11 默认自带，无需额外安装。

### （2）Visual Studio Build Tools

必须安装 **Visual Studio Build Tools 2019+**，且 MSVC 版本不低于 19.20。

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
  ninja-build
```

## 5、首次编译

```bash
# 1. 克隆仓库
git clone <repo-url> AtlasGraph
cd AtlasGraph

# 2. 安装前端依赖
npm install

# 3. 开发模式编译（首次会下载编译 C++ 依赖，耗时 10~20 分钟）
npm run app:dev
```

> **注意**：首次编译时 Tauri 会下载并编译 `lbug` / `kuzu` 的 C++ 源码，此过程可能耗时较长且占用大量 CPU。后续编译会利用 CMakeCache 缓存，通常在数十秒内完成。如编译中断导致缓存损坏，可执行 `cd src-tauri && cargo clean` 清理后重试。

## 6、验证安装

编译成功后，应用窗口会自动弹出。侧边栏应显示数据库连接面板，可选择 Ladybug 或 Neo4j 引擎进行连接测试。

---
- 上一篇：[03-tech-stack.md](../01-overview/03-tech-stack.md)
- 下一篇：[02-run-and-deploy.md](./02-run-and-deploy.md)
- 返回索引：[docs/README.md](../README.md)
