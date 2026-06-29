# 四、图谱画布

> **对应代码**：`src/components/GraphCanvas.tsx`
> **维护提示**：修改图谱渲染或交互逻辑时同步更新本文档。

## 1、概述

`GraphCanvas` 是 AtlasGraph 的核心可视化组件，封装了 `@neo4j-nvl/react` 的 `InteractiveNvlWrapper`，提供力导向图谱渲染、节点/关系交互、全局搜索和 PNG 导出功能。

## 2、数据转换

### （1）节点转换

```typescript
const nvlNodes: Node[] = data.nodes.map((n) => {
    const labels = n.properties?._labels || [];
    const colorIdx = getLabelColorIndex(labels);  // 基于 Label 哈希的颜色索引
    const color = COLORS[colorIdx % COLORS.length];
    const name = props.name || props.title || props.filename || props.value || props.id || props.code || `#${n.id}`;
    return { id: String(n.id), color, size: 30, caption: String(name) };
});
```

- 颜色基于 Label 名称的哈希值确定，相同 Label 的节点颜色一致
- 节点标题智能识别：按优先级尝试 `name` → `title` → `filename` → `value` → `id` → `code` → `#id`

### （2）关系转换

```typescript
const nvlRels: Relationship[] = data.edges
    .map((e) => ({
        id: String(e.id || `${e.source}-${e.target}`),
        from: String(e.source),
        to: String(e.target),
        caption: e.label || "",
        captionSize: 1.8,
    }))
    .filter((r) => r.from && r.to && nodeIdSet.has(r.from) && nodeIdSet.has(r.to));
```

- 过滤掉端点不在节点集合中的关系（防御 NVL 渲染错误导致白屏）

## 3、颜色系统

```typescript
const COLORS = ["#F4B5BD", "#A5E1D3", "#FCE49E", "#CDB4DB", "#B9E1F9", "#FFDAC1", "#C1E1C1", "#FFC0CB"];
```

8 种柔和的粉彩色调，通过 Label 名称哈希映射：

```typescript
function getLabelColorIndex(labels: string[]): number {
    const label = labels[0];
    let hash = 0;
    for (let i = 0; i < label.length; i++) {
        hash = ((hash << 5) - hash + label.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % COLORS.length;
}
```

## 4、交互回调

### （1）鼠标事件

| 事件 | 回调 | 说明 |
|------|------|------|
| 节点点击 | `onNodeClick` | 选中节点，打开详情面板 |
| 关系点击 | `onEdgeClick` | 选中关系，打开详情面板 |
| 画布点击 | `onCanvasClick` | 取消选中，关闭详情面板 |
| 节点右键 | `onNodeRightClick` | 打开节点上下文菜单 |
| 关系右键 | `onEdgeRightClick` | 打开关系上下文菜单 |
| 画布右键 | `onCanvasRightClick` | 打开画布上下文菜单 |

### （2）回调引用模式

使用 `useRef` 保持回调引用最新，避免 NVL 组件因回调变化重新挂载：

```typescript
const callbacksRef = useRef({ onNodeClick, onEdgeClick, ... });
callbacksRef.current = { onNodeClick, onEdgeClick, ... };
```

## 5、视口控制

### （1）缩放

```typescript
const handleZoomIn = () => nvlRef.current.setZoom(nvlRef.current.getScale() * 1.3);
const handleZoomOut = () => nvlRef.current.setZoom(nvlRef.current.getScale() / 1.3);
```

### （2）自适应

```typescript
const handleFit = () => {
    const nodeIds = data.nodes.map(n => String(n.id));
    nvlRef.current.fit(nodeIds.length > 0 ? nodeIds : undefined);
};
```

数据更新后自动延迟 150ms 执行 `fit()`，等待 D3 力导向布局定位完成。

### （3）全屏

通过 `requestFullscreen()` / `exitFullscreen()` API 切换全屏模式。

## 6、全局搜索

搜索框位于画布右上角，支持两层搜索：

1. **本地匹配**：在已加载节点的 caption 中做不区分大小写的包含匹配
2. **数据库搜索**：调用 `onGlobalSearch` 回调，在数据库中执行 `CONTAINS` 查询

```typescript
// 本地匹配
const localMatches = nvlNodes.filter(n =>
    (n.caption || "").toLowerCase().includes(searchText.toLowerCase())
).map(n => String(n.id));

// 数据库搜索
const globalMatches = onGlobalSearch ? await onGlobalSearch(searchText) : [];
```

搜索结果通过 `nvlRef.current.fit(allMatches)` 自动聚焦到匹配节点。

## 7、PNG 导出

```typescript
const handleDownload = async () => {
    const dataUrl = nvlRef.current.getImageDataUrl({ backgroundColor: "#ffffff" });
    const base64Data = dataUrl.split(",")[1];
    const filePath = await save({ filters: [{ name: 'Image', extensions: ['png'] }] });
    if (filePath) {
        const bytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
        await writeFile(filePath, bytes);
    }
};
```

通过 Tauri 的 `@tauri-apps/plugin-dialog` 唤起原生另存为对话框，`@tauri-apps/plugin-fs` 写入文件。

## 8、NVL 配置

```typescript
<InteractiveNvlWrapper
    layout="d3Force"                    // D3 力导向布局
    interactionOptions={{ selectOnClick: true }}
    nvlOptions={{
        allowDynamicMinZoom: true,      // 允许动态最小缩放
        disableTelemetry: true,         // 禁用遥测
    }}
    mouseEventCallbacks={{
        onNodeClick, onRelationshipClick, onCanvasClick,
        onNodeRightClick, onRelationshipRightClick, onCanvasRightClick,
        onPan: true, onZoom: true, onDrag: true,
    }}
/>
```

## 9、空状态处理

当没有节点数据时，`GraphCanvas` 仍然渲染空画布（不返回 null），确保 NVL 组件始终挂载，避免频繁挂载/卸载导致的性能问题。

---
- 上一篇：[03-state-management.md](./03-state-management.md)
- 下一篇：[05-theme-system.md](./05-theme-system.md)
- 返回索引：[docs/README.md](../../README.md)
