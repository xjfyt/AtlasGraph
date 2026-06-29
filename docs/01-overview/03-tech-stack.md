# 三、技术栈

> **对应代码**：`package.json`、`src-tauri/Cargo.toml`、`rust-toolchain.toml`、`tsconfig.json`
> **维护提示**：升级依赖版本时同步更新本文档中的版本号。

## 1、前端技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | 19.1 | UI 框架 |
| TypeScript | 5.8 | 类型安全 |
| Vite | 7.0 | 构建工具与开发服务器 |
| Tailwind CSS | 4.2 | 原子化 CSS 框架 |
| Zustand | 5.0 | 轻量级状态管理 |
| @neo4j-nvl/react | 1.1 | 图谱可视化渲染引擎 |
| @neo4j-nvl/interaction-handlers | 1.1 | NVL 交互处理器 |
| lucide-react | 1.8 | 图标库 |
| clsx | 2.1 | 条件类名拼接 |
| tailwind-merge | 3.5 | Tailwind 类名合并 |
| @tauri-apps/api | 2.x | Tauri 前端 API |
| @tauri-apps/plugin-dialog | 2.7 | 原生文件对话框 |
| @tauri-apps/plugin-fs | 2.5 | 原生文件系统访问 |
| @tauri-apps/plugin-opener | 2.x | 原生链接打开 |

### （1）NVL 依赖说明

`@neo4j-nvl` 底层依赖 `cytoscape` 及其插件进行图布局计算。Vite 配置中需要：
- **排除** `@neo4j-nvl/layout-workers`（使用 SharedWorker + `new URL(..., import.meta.url)`，Vite 优化器会破坏这些 URL）
- **包含** `cytoscape`、`cytoscape-cose-bilkent`、`cose-base`、`graphlib`、`@neo4j-bloom/dagre`、`bin-pack`（CJS 依赖需显式转 ESM）

### （2）构建分包策略

```typescript
// vite.config.ts → build.rollupOptions.output.manualChunks
manualChunks: {
  vendor: ["react", "react-dom", "lucide-react"],
  neo4j: ["cytoscape", "cytoscape-cose-bilkent", "@neo4j-nvl/react", "@neo4j-nvl/interaction-handlers"]
}
```

## 2、后端技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Rust | 1.95.0 (edition 2021) | 系统语言 |
| Tauri | 2.x | 桌面应用框架 |
| tokio | 1.x (full) | 异步运行时 |
| serde / serde_json | 1.x | 序列化 / 反序列化 |
| thiserror | 2.0 | 错误类型派生宏 |
| neo4rs | 0.8 | Neo4j Bolt 协议驱动（可选） |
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
| CMake 3.20+ | Ladybug / Kuzu C++ 编译依赖 |
| Ninja | 加速 C++ 编译（可选） |
| Visual Studio Build Tools 2019+ | Windows MSVC 编译链 |
| Xcode Command Line Tools | macOS Clang 编译链 |

## 4、TypeScript 配置

```json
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
| `tauri-plugin-fs` | `lib.rs` → `.plugin()` | 前端文件读写（导出 PNG） |
| `tauri-plugin-dialog` | `lib.rs` → `.plugin()` | 原生文件/文件夹选择对话框 |
| `tauri-plugin-opener` | `lib.rs` → `.plugin()` | 打开外部链接 |

---
- 上一篇：[02-architecture.md](./02-architecture.md)
- 下一篇：[01-build.md](../02-getting-started/01-build.md)
- 返回索引：[docs/README.md](../README.md)
