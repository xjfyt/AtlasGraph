# 五、主题系统

> **对应代码**：`src/App.css`（CSS 变量定义）、`src/App.tsx`（主题应用逻辑）、`src/components/ThemeView.tsx`（主题切换 UI）
> **维护提示**：新增 CSS 变量或修改主题逻辑时同步更新本文档。

## 1、概述

AtlasGraph 使用 CSS 变量驱动的主题系统，支持三种模式：

| 模式 | 说明 | 存储键 |
|------|------|--------|
| `light` | 浅色主题 | `theme-mode` |
| `dark` | 深色主题 | `theme-mode` |
| `system` | 跟随操作系统 | `theme-mode` |

主题偏好通过 `localStorage("theme-mode")` 持久化。

## 2、CSS 变量定义

### （1）浅色主题（默认）

```css
:root {
    --bg-primary: #ffffff;
    --bg-secondary: #f8fafc;
    --bg-tertiary: #f1f5f9;
    --bg-workspace: #f1f5f9;
    --bg-hover: #f1f5f9;
    --bg-card: #ffffff;
    --bg-graph: #ffffff;

    --text-primary: #334155;
    --text-heading: #0f172a;
    --text-muted: #64748b;
    --text-faint: #687990;
    --text-code: #334155;

    --border: #e2e8f0;
    --border-light: #f1f5f9;

    --accent: #2563eb;
    --accent-hover: #1d4ed8;
    --accent-bg: rgba(59,130,246,0.1);
    --accent-bg-strong: rgba(59,130,246,0.2);

    --nav-bg: #ffffff;
    --nav-text: #64748b;
    --nav-hover-bg: #f1f5f9;
    --nav-hover-text: #0f172a;

    --success-bg: #f0fdf4;  --success-text: #15803d;  --success-border: #bbf7d0;
    --error-bg: #fef2f2;    --error-text: #dc2626;    --error-border: #fecaca;

    --shadow-sm: 0 1px 3px rgba(0,0,0,0.04);
    --shadow-md: 0 4px 12px rgba(0,0,0,0.06);
    --shadow-lg: 0 4px 16px rgba(0,0,0,0.08);
}
```

### （2）深色主题

```css
[data-theme="dark"] {
    --bg-primary: #1a1a2e;
    --bg-secondary: #16213e;
    --bg-tertiary: #0f3460;
    --bg-workspace: #0d1117;
    --bg-hover: #1f2937;
    --bg-card: #1e293b;
    --bg-graph: #161b22;

    --text-primary: #e2e8f0;
    --text-heading: #f1f5f9;
    --text-muted: #94a3b8;
    --text-faint: #94a3b8;
    --text-code: #e2e8f0;

    --border: #334155;
    --border-light: #1e293b;

    --accent: #3b82f6;
    --accent-hover: #60a5fa;
    --accent-bg: rgba(59,130,246,0.15);
    --accent-bg-strong: rgba(59,130,246,0.25);

    --nav-bg: #0d1117;
    --nav-text: #8b949e;
    --nav-hover-bg: rgba(255,255,255,0.06);
    --nav-hover-text: #e2e8f0;

    --success-bg: #0d2818;  --success-text: #4ade80;  --success-border: #166534;
    --error-bg: #2d0f0f;    --error-text: #f87171;    --error-border: #7f1d1d;

    --shadow-sm: 0 1px 3px rgba(0,0,0,0.2);
    --shadow-md: 0 4px 12px rgba(0,0,0,0.3);
    --shadow-lg: 0 4px 16px rgba(0,0,0,0.4);
}
```

## 3、Tailwind CSS 集成

CSS 变量通过 Tailwind 的 `@theme` 指令映射为 Tailwind 颜色：

```css
@theme {
    --color-bg-primary: var(--bg-primary);
    --color-bg-secondary: var(--bg-secondary);
    --color-text-primary: var(--text-primary);
    --color-accent: var(--accent);
    --color-border-primary: var(--border);
    /* ... */
}
```

这使得在 JSX 中可以使用 Tailwind 类名引用主题变量：

```tsx
<div className="bg-bg-primary text-text-primary border-border-primary">
```

## 4、主题应用逻辑

```typescript
// src/App.tsx
useEffect(() => {
    localStorage.setItem("theme-mode", uiStore.themeMode);
    const root = document.documentElement;

    const applyTheme = (dark: boolean) => {
        if (dark) {
            root.setAttribute("data-theme", "dark");
        } else {
            root.removeAttribute("data-theme");
        }
    };

    if (uiStore.themeMode === "system") {
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        applyTheme(mq.matches);
        const handler = (e: MediaQueryListEvent) => applyTheme(e.matches);
        mq.addEventListener("change", handler);
        return () => mq.removeEventListener("change", handler);
    } else {
        applyTheme(uiStore.themeMode === "dark");
    }
}, [uiStore.themeMode]);
```

- 浅色模式：移除 `data-theme` 属性，使用 `:root` 默认变量
- 深色模式：设置 `data-theme="dark"`，使用 `[data-theme="dark"]` 变量覆盖
- 跟随系统：监听 `prefers-color-scheme` 媒体查询变化

## 5、ThemeView 组件

主题切换面板提供三个选项按钮：

| 选项 | 图标 | 说明 |
|------|------|------|
| 浅色 | `IconSun` | 默认浅色主题 |
| 深色 | `IconMoon` | 使用深色背景和浅色文字 |
| 跟随系统 | `IconMonitor` | 自动跟随操作系统设置 |

选中的选项高亮显示（蓝色边框 + 蓝色背景）。

## 6、变量分类总览

| 分类 | 变量前缀 | 数量 | 用途 |
|------|---------|------|------|
| 背景 | `--bg-*` | 8 | 主背景、次背景、卡片、工作区、图谱、悬停、覆盖层 |
| 文字 | `--text-*` | 5 | 主文字、标题、弱化、最弱、代码 |
| 边框 | `--border*` | 3 | 主边框、轻边框、输入框聚焦 |
| 强调色 | `--accent*` | 5 | 主色、悬停、背景、强背景、文字 |
| 导航 | `--nav-*` | 4 | 背景、文字、悬停背景、悬停文字 |
| 状态 | `--success-*` / `--error-*` | 6 | 成功/失败的背景、文字、边框 |
| 阴影 | `--shadow-*` | 3 | 小、中、大阴影 |
| 字体 | `--font-*` | 2 | 无衬线、等宽 |
| 滚动条 | `--scrollbar-thumb` | 1 | 滚动条滑块颜色 |

## 7、扩展主题

画布由 Cytoscape.js 渲染。`GraphCanvas.tsx` 中的 `graphStyle()` 读取当前主题的强调色、关系文字和背景，`MutationObserver` 在主题变更后重新应用样式。导出 PNG 时也会读取当前 `--bg-graph`。

如需新增 CSS 变量，在 `:root` 和 `[data-theme="dark"]` 中同时定义，并在 `@theme` 中映射为 Tailwind 颜色。确保两个主题中都有对应变量，避免切换时出现未定义值。

---
- 上一篇：[04-graph-canvas.md](./04-graph-canvas.md)
- 下一篇：[01-overview.md](../04-build-system/01-overview.md)
- 返回索引：[docs/README.md](../../README.md)
