# 二、运行与部署

> **对应代码**：`package.json`（scripts 字段）、`scripts/tauri-runner.js`、`src-tauri/tauri.conf.json`
> **维护提示**：新增脚本或修改打包配置时同步更新本文档。

## 1、开发模式

### （1）完整开发模式（前端 + 后端热更新）

```bash
npm run app:dev
```

此命令等价于 `node scripts/tauri-runner.js dev`，会：
1. 读取 `package.json` 中的 `atlasConfig.features`
2. 检查 `kuzu` 与 `lbug` 是否冲突
3. 将 features 传递给 `npx tauri dev --features <features> -- --no-default-features`
4. Vite 在 `localhost:1420` 启动前端开发服务器
5. Tauri 编译 Rust 后端并打开桌面窗口

### （2）仅前端开发

```bash
npm run dev
```

仅启动 Vite 开发服务器（`localhost:1420`），不编译 Rust 后端。适用于纯前端 UI 开发调试。

### （3）前端构建验证

```bash
npm run build
```

执行 `tsc && vite build`，验证 TypeScript 类型检查通过并生成生产构建产物到 `dist/` 目录。

## 2、正式打包

### （1）生成安装包

```bash
npm run app:build
```

此命令等价于 `node scripts/tauri-runner.js build`，会：
1. 读取 `atlasConfig.features` 并传递给 Tauri CLI
2. 执行 `npm run build`（前端生产构建）
3. 编译 Rust 后端（release 模式，启用 LTO + strip）
4. 打包为平台原生安装包

### （2）输出路径

打包产物统一输出到：

```
src-tauri/target/release/bundle/
├── dmg/          # macOS 磁盘镜像
├── macos/        # macOS .app 包
├── nsis/         # Windows NSIS 安装程序
├── msi/          # Windows MSI 安装程序
└── deb/          # Linux Debian 包
```

### （3）各平台产物格式

| 平台 | 格式 | 说明 |
|------|------|------|
| Windows | `.exe` (NSIS) | 安装向导式安装程序 |
| Windows | `.msi` | 标准 MSI 安装包 |
| macOS | `.dmg` | 磁盘镜像，拖拽安装 |
| macOS | `.app` | 应用程序包 |
| Linux | `.deb` | Debian/Ubuntu 安装包 |

## 3、Tauri 配置

### （1）应用窗口配置

```json
// src-tauri/tauri.conf.json
{
  "app": {
    "windows": [{
      "title": "AtlasGraph",
      "width": 1024,
      "height": 640,
      "minWidth": 720,
      "minHeight": 480,
      "center": true,
      "visible": false
    }]
  }
}
```

窗口初始 `visible: false`，由 Rust 侧 `show_window` 命令在前端加载完成后显示，避免白屏闪烁。

### （2）应用标识

```json
{
  "productName": "AtlasGraph",
  "version": "0.1.7",
  "identifier": "com.xjfyt.atlas-graph"
}
```

### （3）macOS 最低版本

```json
{
  "bundle": {
    "macOS": {
      "minimumSystemVersion": "13.3"
    }
  }
}
```

## 4、开发调试技巧

### （1）Rust 后端日志

开发模式下 Rust 的 `println!` 和 `eprintln!` 输出会显示在 Tauri 的终端窗口中。

### （2）前端 DevTools

开发模式下可右键 → "检查元素" 打开 WebView DevTools，或使用快捷键 `Ctrl+Shift+I`（Windows/Linux）/ `Cmd+Option+I`（macOS）。

### （3）清理编译缓存

```bash
cd src-tauri
cargo clean
```

当编译中断或出现奇怪的链接错误时，清理缓存后重新编译通常能解决问题。

### （4）仅编译 Rust 后端

```bash
cd src-tauri
cargo build
```

验证 Rust 代码是否能通过编译，不启动前端和窗口。

---
- 上一篇：[01-build.md](./01-build.md)
- 下一篇：[03-configuration.md](./03-configuration.md)
- 返回索引：[docs/README.md](../README.md)
