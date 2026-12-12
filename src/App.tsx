import { useEffect, useMemo } from "react";
import { initialize } from "./hooks/useDatabaseActions";
import { useCanvasActions } from "./hooks/useCanvasActions";
import SchemaView from "./components/SchemaView";
import "./App.css";

import ConnectView from "./components/ConnectView";
import HistoryView from "./components/HistoryView";
import ThemeView from "./components/ThemeView";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import QueryEditor from "./components/QueryEditor";
import ResultPanel from "./components/ResultPanel";
import { useGraphStore } from "./store/graphStore";
import { useUIStore } from "./store/uiStore";

function App() {
  const graphStore = useGraphStore();
  const uiStore = useUIStore();
  const actions = useCanvasActions();
  useEffect(() => { void initialize(); }, []);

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

  useEffect(() => {
    if (uiStore.activeTool !== "create_edge") {
      graphStore.setDrawingEdgeSource(null);
    }
  }, [uiStore.activeTool]);

  const mergedData = useMemo(() => ({
    nodes: [...graphStore.graphData.nodes, ...graphStore.tempData.nodes],
    edges: [...graphStore.graphData.edges, ...graphStore.tempData.edges]
  }), [graphStore.graphData, graphStore.tempData]);

  return (
    <div className="flex w-full h-full overflow-hidden">
      <Sidebar>
        {uiStore.activeNav === "database" && (
          <>
            <ConnectView />
            <SchemaView />
          </>
        )}
        {uiStore.activeNav === "history" && <HistoryView />}
        {uiStore.activeNav === "theme" && <ThemeView />}
      </Sidebar>

      <main className="flex-1 flex flex-col min-w-0 bg-bg-workspace overflow-hidden">
        <Header />
        <div className="flex-1 flex flex-col p-4 gap-3 overflow-hidden">
          <QueryEditor />
          {graphStore.error && (
            <div className="error-box" role="alert">
              <button className="cursor-pointer" title="关闭错误提示" onClick={() => graphStore.setError("")}>×</button>
              <span>{graphStore.error}</span>
            </div>
          )}
          <ResultPanel mergedData={mergedData} {...actions} />
        </div>
      </main>
    </div>
  );
}

export default App;
