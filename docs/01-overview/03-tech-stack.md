# 三、技术栈

> **对应代码**：`package.json`、`web/package.json`、`src-tauri/Cargo.toml`、`rust-toolchain.toml`、`tsconfig.json`
> **维护提示**：升级依赖版本时同步更新本文档中的版本号。

版本表概括依赖系列。精确版本以根目录与 `web/` 各自的 `package-lock.json` 及 `src-tauri/Cargo.lock` 为准。

## 1、前端技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | 19 | UI 框架 |
| TypeScript | 5.8 | 类型安全 |
| Vite | 7 | 构建工具与开发服务器 |
| Tailwind CSS | 4.2 | 原子化 CSS 框架 |
| Zustand | 5.0 | 轻量级状态管理 |
| Cytoscape.js | 3.33 | 画布渲染、布局、交互与 PNG 输出 |
| lucide-react | 1.8 | 图标库 |
| clsx | 2.1 | 条件类名拼接 |
| tailwind-merge | 3.5 | Tailwind 类名合并 |
| @tauri-apps/api | 2.x | Tauri 前端 API |
| @tauri-apps/plugin-dialog | 2.7 | 原生文件对话框 |
| @tauri-apps/plugin-fs | 2.5 | 原生文件系统访问 |
| @tauri-apps/plugin-opener | 2.x | 原生链接打开 |

### （1）构建分包

`vite.config.ts` 将 React、React DOM 和 lucide-react 归入 `vendor`，将 Cytoscape.js 独立为 `graph`。桌面壳和 Web 服务使用同一份 `dist/`。

### （2）Web 服务

`web/` 是独立的 Node.js ESM 项目。仓库推荐用 Node.js 24 运行开发脚本和测试。`node:http` 负责静态资源和 JSON 接口，`neo4j-driver` 6 负责连接、参数化查询和流式读行。`node:test` 运行服务测试，Playwright 在根项目负责浏览器验收。

## 2、桌面后端技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Rust | 1.95.0 (edition 2021) | 系统语言 |
| Tauri | 2.x | 桌面应用框架 |
| tokio | 1.x (full) | 异步运行时 |
| serde / serde_json | 1.x | 序列化 / 反序列化 |
| thiserror | 2.0 | 错误类型派生宏 |
| neo4rs | 0.9.0-rc.12 | Neo4j Bolt 协议驱动（可选） |
| lbug | 0.15.3 | Ladybug 嵌入式图数据库（可选） |
| kuzu | 0.11.3 | Kuzu 嵌入式图数据库（可选） |
| tauri-plugin-dialog | 2.x | 原生对话框插件 |
| tauri-plugin-fs | 2.x | 文件系统插件 |
| tauri-plugin-opener | 2.x | 链接打开插件 |

### （1）Rust 工具链

```toml
# rust-toolchain.toml
[toolchain]
channel = "1.95.0"
profile = "minimal"
components = ["clippy", "rustfmt"]
```

### （2）Release 优化配置

```toml
[profile.release]
panic = "abort"       # panic 时直接退出，减小体积
codegen-units = 1     # 单线程代码生成，最大化优化
lto = true            # 链接时优化
opt-level = "z"       # 针对体积优化
strip = true          # 剥离调试信息和符号表
```

### （3）开发模式优化

```toml
[profile.dev.package.lbug]
opt-level = 3         # lbug 在 dev 模式下也用最高优化
debug = false

[profile.dev.package.kuzu]
opt-level = 3         # kuzu 同理
debug = false
```

## 3、构建工具链

| 工具 | 用途 |
|------|------|
| npm | 前端包管理 |
| Vite 7 | 前端构建与 HMR |
| Tauri CLI 2.x | 应用打包与签名 |
| CMake | Ladybug / Kuzu C++ 编译依赖 |
| Ninja | 加速 C++ 编译（可选） |
| Visual Studio Build Tools | Windows MSVC 编译链 |
| Xcode Command Line Tools | macOS Clang 编译链 |

## 4、TypeScript 配置

```jsonc
// tsconfig.json 关键项
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  }
}
```

## 5、Tauri 插件清单

| 插件 | 注册方式 | 功能 |
|------|---------|------|
| `tauri-plugin-fs` | `lib.rs` → `.plugin()` | 导出 PNG、CSV 和 JSON |
| `tauri-plugin-dialog` | `lib.rs` → `.plugin()` | 原生文件选择和另存为对话框 |
| `tauri-plugin-opener` | `lib.rs` → `.plugin()` | 打开外部链接 |

---
- 上一篇：[02-architecture.md](./02-architecture.md)
- 下一篇：[01-build.md](../02-getting-started/01-build.md)
- 返回索引：[docs/README.md](../README.md)
