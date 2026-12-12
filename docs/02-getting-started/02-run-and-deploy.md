# 二、运行与部署

> **对应代码**：`package.json`（scripts 字段）、`scripts/tauri-runner.js`、`src-tauri/tauri.conf.json`、`web/server.mjs`、`compose.yaml`
> **维护提示**：新增脚本或修改打包配置时同步更新本文档。

完整的 Docker 演示、数据卷与现有数据库接入方式见 [Web 部署手册](../07-user-guide/02-web.md)。以下命令均从仓库根目录执行。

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

### （2）启动 Web 服务

以下示例在本机启动登录模式，连接已有的 Neo4j。命令使用 Bash 或 Zsh，账号密码在页面登录时填写。

```bash
npm ci
npm --prefix web ci
npm run build
ATLAS_MODE=login NEO4J_URI=bolt://127.0.0.1:7687 npm run web:start
```

打开 [http://127.0.0.1:8080](http://127.0.0.1:8080)。另开终端执行以下命令，第一项验证进程，第二项检查页面使用的模式和数据库。数据库连通性在登录时验证。

```bash
curl -fsS http://127.0.0.1:8080/healthz
curl -fsS http://127.0.0.1:8080/api/config
```

Web 服务直接读取进程环境。若希望从已配置的 `.env` 读取已有数据库参数，可使用 `node --env-file=.env web/server.mjs`。设置的 URI 必须从当前 Node.js 所在环境可达。

### （3）浏览器热更新

保留上面的 Node.js 服务，在第二个终端执行 `npm run dev`，打开 [http://localhost:1420](http://localhost:1420)。Vite 将 `/api` 转发到 `127.0.0.1:8080`。修改 React 代码后能看到热更新，修改 `web/*.mjs` 需重启后端。`npm run preview` 只预览静态构建，无法代替 Web 服务。

### （4）Docker 部署

使用 `compose.yaml` 接入已有 Neo4j，或使用 `compose.demo.yaml` 创建独立演示库并导入 `examples/team.cypher`。两者默认都把页面绑定在 `127.0.0.1:18080`。演示库需要单独设置 `DEMO_PASSWORD`。完整命令和验证步骤见 [Web 部署手册](../07-user-guide/02-web.md)。

## 2、桌面端正式打包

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

默认打包目录如下，实际生成的格式取决于目标平台。

```text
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

```jsonc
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
  "version": "0.2.1",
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

仅在排查构建缓存问题时使用。该命令会移除已有编译产物，下一次构建需重新编译依赖。

### （4）仅编译 Rust 后端

```bash
cd src-tauri
cargo build
```

使用 Cargo 默认特性验证 Rust 编译，不启动前端和窗口。若需改变引擎组合，显式传入 `--no-default-features --features neo4j,kuzu` 等参数。

---
- 上一篇：[01-build.md](./01-build.md)
- 下一篇：[03-configuration.md](./03-configuration.md)
- 返回索引：[docs/README.md](../README.md)
