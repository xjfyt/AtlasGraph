# 四、错误处理

> **对应代码**：`src-tauri/src/database/error.rs`、`src/utils/dbUtils.ts`（friendlyDbError）
> **维护提示**：新增错误类型或修改错误翻译逻辑时同步更新本文档。

## 1、后端错误类型

### （1）AppError 枚举

```rust
// src-tauri/src/database/error.rs
#[derive(Error, Debug)]
pub enum AppError {
    #[error("数据库连接错误: {0}")]
    ConnectionError(String),

    #[error("查询执行失败: {0}")]
    QueryError(String),

    #[error("系统错误: {0}")]
    SystemError(String),

    #[error("无效的操作: {0}")]
    InvalidOperation(String),
}
```

| 变体 | 触发场景 | 示例 |
|------|---------|------|
| `ConnectionError` | 连接失败、连接已断开、参数校验不通过 | URI 为空、密码错误、连接超时 |
| `QueryError` | Cypher 执行失败 | 语法错误、运行时异常 |
| `SystemError` | 系统级错误 | 配置错误、目录创建失败 |
| `InvalidOperation` | 不支持的操作 | 切换数据库（非 Neo4j）、未知引擎类型 |

### （2）错误序列化

`AppError` 实现了自定义的 `Serialize` trait，直接将错误消息序列化为字符串：

```rust
impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where S: serde::Serializer
    {
        serializer.serialize_str(&self.to_string())
    }
}
```

这确保 Tauri IPC 传递给前端的是可读的错误消息字符串，而非复杂的错误对象。

## 2、前端错误处理

### （1）错误友好化

`friendlyDbError()` 函数（`src/utils/dbUtils.ts`）将后端错误翻译为用户友好的中文提示：

```typescript
export function friendlyDbError(err: any): string {
    const s = String(err?.toString?.() ?? err ?? "");

    // Neo4j 唯一约束冲突
    const uc = s.match(/Node\((\d+)\) already exists with label `?(\w+)`? and property `?(\w+)`? = '([^']+)'/);
    if (uc) {
        return `数据库存在唯一约束：已有 ${uc[2]} 节点（ID=${uc[1]}）的 ${uc[3]} = '${uc[4]}'...`;
    }

    // Ladybug 主键缺失
    if (/expects primary key/i.test(s)) {
        return `Ladybug 该 NODE TABLE 需要主键属性，但当前 CREATE 未提供。${s}`;
    }

    // Ladybug 并发锁定
    if (/Could not set lock on file/i.test(s)) {
        return "Ladybug 数据库已被其他实例占用。...";
    }

    return s;  // 无法识别的错误原样返回
}
```

### （2）错误展示

错误通过 `graphStore.setError()` 存储，在 `App.tsx` 中以错误提示框展示：

```tsx
{graphStore.error && (
    <div className="error-box">
        <span>⚠️</span>
        <span>{graphStore.error}</span>
    </div>
)}
```

## 3、错误处理流程

```
后端返回 Err(AppError)
    → Tauri IPC 序列化为字符串
    → 前端 invoke() 的 Promise reject
    → catch(err) 捕获
    → friendlyDbError(err) 翻译
    → graphStore.setError(message)
    → UI 展示错误提示框
```

## 4、各引擎常见错误

### （1）Neo4j

| 错误消息 | 原因 | 用户提示 |
|---------|------|---------|
| `连接 URI 不能为空` | 未填写 URI | 请填写连接地址 |
| `密码不能为空` | 未填写密码 | 请填写密码 |
| `Neo4j 连接失败: ...` | 服务不可达 | 检查服务是否运行 |
| `连接验证失败: ...` | 认证失败 | 检查用户名密码 |
| `查询执行失败: ...` | Cypher 语法或运行时错误 | 检查 Cypher 语法 |

### （2）Ladybug

| 错误消息 | 原因 | 用户提示 |
|---------|------|---------|
| `Ladybug 数据库路径不能为空` | 未填写路径 | 请指定数据库路径 |
| `Ladybug Database 初始化失败: ...` | 路径权限或损坏 | 检查路径权限 |
| `Ladybug 查询执行失败: ...` | Cypher 不兼容 | 使用 Ladybug 支持的 Cypher 子集 |
| `Could not set lock on file` | 并发锁定冲突 | 关闭其他读写实例 |

### （3）Kuzu

| 错误消息 | 原因 | 用户提示 |
|---------|------|---------|
| `Kuzu 数据库路径不能为空` | 未填写路径 | 请指定数据库路径 |
| `Kuzu Database 初始化失败: ...` | 路径权限或损坏 | 检查路径权限 |
| `Kuzu 查询执行失败: ...` | Cypher 不兼容 | 使用 Kuzu 支持的 Cypher 子集 |

## 5、扩展错误类型

如需新增错误变体，在 `AppError` 枚举中添加：

```rust
#[error("新错误类型: {0}")]
NewError(String),
```

并在 `lib.rs` 的 `invoke_handler` 中确保新错误能被正确序列化传递到前端。同时在 `friendlyDbError()` 中添加对应的翻译规则。

---
- 上一篇：[03-tauri-commands.md](./03-tauri-commands.md)
- 下一篇：[01-overview.md](../03-frontend/01-overview.md)
- 返回索引：[docs/README.md](../../README.md)
