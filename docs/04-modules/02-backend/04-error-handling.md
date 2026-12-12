# 四、错误处理

> **对应代码**：`src-tauri/src/database/error.rs`、`src/utils/dbUtils.ts`、`web/database.mjs`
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

`friendlyDbError()` 读取错误对象的 `message` 或传入的错误字符串，对唯一约束、主键缺失和文件锁冲突给出中文说明。其他错误保留驱动返回的描述。

### （2）错误展示

连接和切库错误通过 `engineStates[dbType].connectMsg` 显示在连接面板。查询与图形操作错误写入 `graphStore.error`，由 `App.tsx` 中的提示框展示。全屏状态下，结果面板内也显示该错误。

## 3、Web 错误响应

`command()` 检查 HTTP 响应的内容类型与状态码。非成功响应形如 `{"error":"共享只读模式仅允许预设查询。"}`。连接异常不会把内部地址直接返回给浏览器。

| 状态码 | 常见原因 | 排查方向 |
|--------|----------|----------|
| 400 / 415 | 参数、JSON 或请求类型错误，登录模式下也可能是 Cypher 语法错误 | 检查请求格式和语法位置 |
| 401 / 403 | 登录凭据缺失或错误、角色权限不足、只读模式提交了任意查询 | 核实服务模式和账号权限 |
| 413 | 请求体超过 128 KiB | 精简请求正文 |
| 429 | Neo4j 返回登录频率限制 | 暂停重试并确认账号配置 |
| 503 | 服务不可用、目标库不存在、共享账号配置错误或并发请求过多 | 从 Node.js 所在环境检查数据库和服务配置 |
| 504 | 事务超时 | 缩小匹配范围，检查查询成本和超时设置 |

## 4、各引擎常见错误

### （1）Neo4j

| 错误消息 | 原因 | 用户提示 |
|---------|------|---------|
| `连接 URI 不能为空` | 未填写 URI | 请填写连接地址 |
| `密码不能为空` | 未填写密码 | 请填写密码 |
| `Neo4j 连接失败: ...` | 服务不可达 | 检查服务是否运行 |
| `连接数据库 … 失败` | 目标库不可用或权限不足 | 检查数据库名、状态和权限 |
| `查询执行失败: ...` | Cypher 语法或运行时错误 | 检查 Cypher 语法 |

### （2）Ladybug

| 错误消息 | 原因 | 用户提示 |
|---------|------|---------|
| `Ladybug 数据库路径不能为空` | 未填写路径 | 请指定数据库路径 |
| `Ladybug 初始化失败: ...` | 路径权限或损坏 | 检查路径权限 |
| `查询执行失败: ...` | Cypher 不兼容 | 使用 Ladybug 支持的 Cypher 子集 |
| `Could not set lock on file` | 并发锁定冲突 | 关闭其他读写实例 |

### （3）Kuzu

| 错误消息 | 原因 | 用户提示 |
|---------|------|---------|
| `Kuzu 数据库路径不能为空` | 未填写路径 | 请指定数据库路径 |
| `Kuzu 初始化失败: ...` | 路径权限或损坏 | 检查路径权限 |
| `查询执行失败: ...` | Cypher 不兼容 | 使用 Kuzu 支持的 Cypher 子集 |

## 5、扩展错误类型

如需新增错误变体，在 `AppError` 枚举中添加：

```rust
#[error("新错误类型: {0}")]
NewError(String),
```

确认 `Display` 消息中没有凭据，再在 `friendlyDbError()` 中按需添加翻译规则。对 Web 错误则在 `databaseError()` 中添加对应的状态码与可公开提示。

---
- 上一篇：[03-tauri-commands.md](./03-tauri-commands.md)
- 下一篇：[01-overview.md](../03-frontend/01-overview.md)
- 返回索引：[docs/README.md](../../README.md)
