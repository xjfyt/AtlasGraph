# 一、编码规范

> **对应代码**：全项目
> **维护提示**：团队编码约定变更时同步更新本文档。

## 1、前端编码规范

### （1）TypeScript

- 启用 `strict` 模式，包括 `noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch`
- 使用 `interface` 定义对象类型，`type` 定义联合类型或工具类型
- 组件 Props 使用 `interface` 并导出（便于复用）

```typescript
// 推荐
export interface DetailPanelProps {
    detail: DetailInfo;
    setDetail: (v: DetailInfo | null) => void;
}

// 避免
type DetailPanelProps = {
    detail: DetailInfo;
    // ...
}
```

### （2）React 组件

- 函数组件 + 箭头函数导出
- 使用 `useCallback` 包裹传递给子组件的回调（避免不必要的重渲染）
- 使用 `useMemo` 包裹计算密集的派生数据
- 使用 `useRef` 保持回调引用最新（如 NVL 回调模式）

```typescript
export default function MyComponent({ data }: MyComponentProps) {
    const handleClick = useCallback(() => { /* ... */ }, [deps]);
    const computed = useMemo(() => expensive(data), [data]);
    return <div onClick={handleClick}>{computed}</div>;
}
```

### （3）样式

- 优先使用 Tailwind CSS 类名
- 复杂样式使用 CSS 变量（`var(--xxx)`）
- 避免内联样式（除非是动态计算的值）
- 主题相关颜色必须使用 CSS 变量，不可硬编码

### （4）状态管理

- 全局状态使用 Zustand Store
- 组件局部状态使用 `useState`
- 避免 prop drilling，通过 Store 共享状态

## 2、后端编码规范

### （1）Rust

- 使用 `clippy` 进行代码检查
- 使用 `rustfmt` 格式化代码
- 错误处理使用 `Result<T, AppError>`，避免 `unwrap()`
- 异步函数使用 `async fn`，在 Tokio 运行时中执行

### （2）错误处理

- 自定义错误类型使用 `thiserror` 派生宏
- 错误消息使用中文（面向终端用户）
- 实现 `Serialize` trait 以便 Tauri IPC 传递

```rust
#[derive(Error, Debug)]
pub enum AppError {
    #[error("数据库连接错误: {0}")]
    ConnectionError(String),
    // ...
}
```

### （3）条件编译

- 使用 `#[cfg(feature = "...")]` 控制编译范围
- 在 `match` 分支上使用条件编译属性
- 未启用的引擎不应产生任何运行时开销

### （4）并发

- `AppState` 中的连接实例使用 `Arc<Mutex<Option<T>>>` 保护
- 锁在 `.await` 点持有，同一引擎同一时刻只能执行一个操作
- 避免死锁：不在持锁状态下调用外部服务

## 3、提交规范

### （1）Commit Message 格式

```
type(scope): 描述
```

| type | 说明 |
|------|------|
| `feat` | 新功能 |
| `fix` | 修复 |
| `refactor` | 重构 |
| `docs` | 文档 |
| `style` | 样式 |
| `test` | 测试 |
| `chore` | 构建/工具 |

### （2）示例

```
feat(neo4j): 支持多数据库切换
fix(lbug): 修复只读模式下 CHECKPOINT 失败
docs: 新增数据库引擎对比文档
refactor(frontend): 提取 useDatabaseActions Hook
```

## 4、命名约定

### （1）前端

| 类型 | 约定 | 示例 |
|------|------|------|
| 组件 | PascalCase | `GraphCanvas`、`DetailPanel` |
| Hook | camelCase（use 前缀） | `useDatabaseActions` |
| Store | camelCase（use 前缀） | `useDBStore`、`useGraphStore` |
| 工具函数 | camelCase | `lbugOffset`、`friendlyDbError` |
| 类型/接口 | PascalCase | `DetailInfo`、`HistoryItem` |
| CSS 类名 | kebab-case | `form-section`、`context-menu-item` |

### （2）后端

| 类型 | 约定 | 示例 |
|------|------|------|
| 模块 | snake_case | `database`、`neo4j` |
| 结构体 | PascalCase | `AppState`、`GraphData` |
| 函数 | snake_case | `connect`、`execute` |
| 枚举 | PascalCase | `AppError` |
| 常量 | SCREAMING_SNAKE_CASE | — |

---
- 上一篇：[02-feature-flags.md](../04-modules/04-build-system/02-feature-flags.md)
- 下一篇：[02-troubleshooting.md](./02-troubleshooting.md)
- 返回索引：[docs/README.md](../README.md)
