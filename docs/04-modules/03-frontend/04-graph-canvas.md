# 四、图谱画布

> **对应代码** `src/components/GraphCanvas.tsx`、`src/components/graphElements.ts`、`src/hooks/useCanvasActions.ts`、`src/utils/colors.ts`
>
> **维护提示** 布局、标题、搜索范围或保存策略变化时同步更新本页。

## 1、从数据库对象到画布元素

`graphElements()` 把 `GraphData` 转成 Cytoscape.js 的节点和边集合。节点与关系的数字 ID 可能相同，因此画布分别使用 `node:` 与 `edge:` 前缀，并在 `data.dbId` 中保存数据库 ID。回调读取 `dbId`，不将画布内部前缀提交给数据库。

| 字段 | 转换规则 |
|------|----------|
| 节点标题 | 依次取 `name`、`title`、`filename`、`value`、`code`、`id`，再尝试第一个标签或内部 ID |
| 节点颜色 | `getLabelColor()` 对第一个标签做哈希，与图谱概览共用颜色映射。缺少标签或为 `Unknown` 时显示灰色 |
| 关系 | 标签显示关系类型，箭头从 `source` 指向 `target`。只绘制两个端点都在节点集合中的边 |
| 状态 | `draft` 标记草稿，`active` 高亮选中元素或连线起点，`match` 标明搜索命中 |

## 2、布局与视口

| 选项 | Cytoscape.js 名称 | 适合的数据 |
|------|-------------------|------------|
| 力导向 | `cose` | 有关系的小型子图，先按环形放置再计算布局 |
| 层次 | `breadthfirst` | 需要分层查看的关联图 |
| 环形 | `circle` | 观察相邻和跨圈连线 |
| 网格 | `grid` | 大量实体或没有关系的独立节点 |

力导向计算量随节点数量增长。超过 200 个节点时，组件禁用力导向，已选力导向会自动使用网格。没有关系时也用网格排列独立节点。改变布局会重新排列，点击“适应屏幕”只调整视口。

`cy.json({ elements })` 更新元素。节点或关系集合发生变化时重新布局，只改属性时尽量保留手工拖动的位置。`ResizeObserver` 监听容器大小，`MutationObserver` 监听页面主题，卸载时两者都会断开并销毁 Cytoscape 实例。

## 3、点击、右键与编辑

`tap` 根据目标分派为节点、关系或空白区域点击。`cxttap` 将画布内位置换算为窗口坐标，再打开右键菜单。事件通过 `useRef` 读取当前回调，避免切换工具后仍引用旧状态。

在“添加连线”模式依次选择两个已保存的不同节点，第一次点击选择起点，再次点击同一节点可取消选择。关系尚未提交时以草稿样式显示。保存、取消以及真实数据库操作由 `useCanvasActions` 处理。

## 4、两层搜索

画布对已加载节点的属性做不区分大小写的子串匹配，同时请求数据库。Neo4j 检索 `name`、`title`、`filename`、`value`、`code`。嵌入式查询使用 `name`，如果表结构缺少该列，可改用自定义 Cypher 查询实际字段。Web 通过 `search` 模板检索。

匹配 ID 去重后用于节点高亮和视口聚焦。清除搜索会移除匹配标记，已加载的节点仍保留在画布。要恢复原始子图，请重新执行最初的查询。

## 5、PNG 与数据导出

`cy.png()` 使用当前主题背景导出完整图谱，限制最大宽度 3200、最大高度 2400。图片只包含画布元素，不包含侧栏、属性面板和菜单。CSV 与 JSON 由 `ResultPanel` 从当前数据生成。`saveResult()` 在桌面端调用 Tauri 另存为和文件写入接口，在浏览器创建 Blob 下载链接并在使用后释放。

---
- 上一篇：[03-state-management.md](./03-state-management.md)
- 下一篇：[05-theme-system.md](./05-theme-system.md)
- 返回索引：[docs/README.md](../../README.md)
