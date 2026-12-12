import { useState, useEffect, useMemo } from "react";
import { FileJson, FileSpreadsheet, Network } from "lucide-react";
import GraphCanvas from "./GraphCanvas";
import DetailPanel from "./DetailPanel";
import GraphToolbar from "./GraphToolbar";
import ContextMenu from "./ContextMenu";
import ResultTable from "./ResultTable";
import { IconGraph, IconTable, IconRaw, IconMaximize, IconMinimize, IconX } from "./icons";
import { useGraphStore } from "../store/graphStore";
import { useUIStore } from "../store/uiStore";
import { useDBStore } from "../store/dbStore";
import { resultCsv, resultTable } from "./resultData";
import { saveResult } from "./saveResult";
import type { ContextMenuState } from "../types";
import "./result.css";

interface ResultPanelProps {
  mergedData: { nodes: any[], edges: any[] };
  handleNodeClick: (nodeId: string) => void;
  handleEdgeClick: (edgeId: string) => void;
  handleCanvasClick: () => void;
  handleNodeRightClick: (nodeId: string, x: number, y: number) => void;
  handleEdgeRightClick: (edgeId: string, x: number, y: number) => void;
  handleCanvasRightClick: (x: number, y: number) => void;
  handleGlobalSearch?: (text: string) => Promise<string[]>;
  handleMenuItemClick: (action: string, target?: ContextMenuState) => void;
  handleSaveProp: (key: string, val: string) => Promise<void>;
  handleDeleteProp: (key: string) => void;
  handleSaveTempEntity: (labelOrType: string, customProps: any) => Promise<void>;
  handleCancelTempEntity: () => void;
}

const tabs = [
  { id: "graph", label: "Graph", title: "图谱", Icon: IconGraph },
  { id: "table", label: "Table", title: "查询结果表格", Icon: IconTable },
  { id: "raw", label: "RAW", title: "JSON 原始结果", Icon: IconRaw },
];

export default function ResultPanel({
  mergedData,
  handleNodeClick, handleEdgeClick, handleCanvasClick,
  handleNodeRightClick, handleEdgeRightClick, handleCanvasRightClick, handleGlobalSearch, handleMenuItemClick,
  handleSaveProp, handleDeleteProp, handleSaveTempEntity, handleCancelTempEntity,
}: ResultPanelProps) {
  const { graphData, execTime, loading, error, stale, setError, drawingEdgeSource, setDrawingEdgeSource } = useGraphStore();
  const { activeTab, setActiveTab, detail, setDetail, setContextMenu, activeTool, setActiveTool } = useUIStore();
  const state = useDBStore(s => s.engineStates[s.dbType]);
  const connected = !!state?.connected;
  const canEdit = connected && !state.readOnly && !state.connecting && !stale;
  const [fullscreen, setFullscreen] = useState(false);
  const table = useMemo(() => resultTable(graphData), [graphData]);
  const showResult = !!(graphData.columns?.length || table.rows.length || execTime !== null);

  useEffect(() => {
    const update = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  useEffect(() => {
    if (!canEdit || activeTab !== "graph") {
      setActiveTool("pointer");
      setDrawingEdgeSource(null);
    }
    setContextMenu(null);
  }, [activeTab, canEdit, setActiveTool, setContextMenu, setDrawingEdgeSource]);

  function resetTool() {
    setDrawingEdgeSource(null);
    setActiveTool("pointer");
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.getElementById("result-panel-root")?.requestFullscreen();
    } catch {
      setError("当前窗口不支持全屏，可收起左侧栏扩大画布。");
    }
  }

  async function download(extension: "csv" | "json") {
    try {
      const blob = extension === "csv"
        ? new Blob([resultCsv(table)], { type: "text/csv;charset=utf-8" })
        : new Blob([JSON.stringify(graphData, null, 2)], { type: "application/json" });
      await saveResult(blob, extension);
    } catch (err) {
      setError(`导出失败，${String(err)}`);
    }
  }

  return (
    <div id="result-panel-root" className="relative flex-1 min-h-0 flex overflow-hidden bg-bg-primary">
      <div className="result-main flex-1 min-w-0 bg-bg-card rounded-[10px] border border-border-primary flex flex-col overflow-hidden shadow-sm">
        <div className="result-tabs">
          <div className="result-tabs-left">
            {tabs.map(({ id, label, title, Icon }) => (
              <button key={id} title={title} className={`tab-btn ${activeTab === id ? "is-active" : ""}`}
                aria-pressed={activeTab === id} onClick={() => setActiveTab(id)}>
                <Icon />{label}
              </button>
            ))}
          </div>
          <div className="result-tabs-right">
            {showResult && !stale && <>
              <button className="tab-icon-btn" title="导出表格 CSV" onClick={() => download("csv")}><FileSpreadsheet /></button>
              <button className="tab-icon-btn" title="导出结果 JSON" onClick={() => download("json")}><FileJson /></button>
            </>}
            <button className="tab-icon-btn" title={fullscreen ? "退出全屏" : "全屏"} onClick={toggleFullscreen}>
              {fullscreen ? <IconMinimize /> : <IconMaximize />}
            </button>
          </div>
        </div>

        {fullscreen && error && <div className="error-box">{error}</div>}
        <div className="flex-1 relative min-h-0 overflow-hidden bg-bg-graph">
          {connected && <div className={`absolute inset-0 ${activeTab === "graph" ? "" : "invisible"}`}>
            <GraphCanvas
              data={mergedData} selectedEntity={detail}
              onNodeClick={handleNodeClick} onEdgeClick={handleEdgeClick} onCanvasClick={handleCanvasClick}
              onNodeRightClick={handleNodeRightClick} onEdgeRightClick={handleEdgeRightClick}
              onCanvasRightClick={handleCanvasRightClick} onGlobalSearch={handleGlobalSearch}
            />
            {canEdit && <GraphToolbar />}
            <ContextMenu canEdit={canEdit} handleMenuItemClick={handleMenuItemClick} />
            {canEdit && activeTool !== "pointer" && (
              <div className="absolute bottom-4 left-4 bg-accent text-white px-3 py-2 rounded-lg text-xs shadow-md z-50 flex items-center gap-2">
                <span>{activeTool === "create_node" ? "点击空白处添加节点" : drawingEdgeSource ? "点击目标节点" : "点击起始节点"}</span>
                <button onClick={resetTool} title="取消创建" className="cursor-pointer"><IconX className="w-4 h-4" /></button>
              </div>
            )}
          </div>}
          {(!connected || activeTab === "graph" && !mergedData.nodes.length && activeTool === "pointer") && (
            <div className="graph-placeholder">
              <Network size={30} strokeWidth={1.5} />
              <strong>{!connected ? "连接数据库，开始探索图谱" : loading ? "正在查询…" :
                table.rows.length ? "结果中没有可绘制的节点" : "画布上暂无节点"}</strong>
              <span>{!connected ? "连接后可在这里查看节点和关系" : table.rows.length ?
                "切换到 Table 查看查询结果" : "从图谱概览中选择实体，或搜索节点名称"}</span>
            </div>
          )}
          {connected && activeTab === "table" && (
            showResult ? <ResultTable table={table} onNodeClick={handleNodeClick} onEdgeClick={handleEdgeClick} />
              : <div className="empty-state">执行查询后会在这里显示表格结果</div>
          )}
          {connected && activeTab === "raw" && <div className="table-view custom-scrollbar">
            {showResult ? <pre>{JSON.stringify(graphData, null, 2)}</pre> :
              <div className="empty-state">执行查询后会在这里显示原始结果</div>}
          </div>}
        </div>

        <div className="result-status" role="status">
          {loading ? <span>处理中…</span> : connected ? <>
            {stale ? <strong>上次查询结果 · 请重新查询后再编辑或导出</strong> : error && <strong>操作失败</strong>}
            {graphData.truncated && <strong>已达上限，仅显示部分结果</strong>}
            {graphData.rows && <span>{graphData.rows.length} 行</span>}
            <span>{graphData.nodes.length} 个节点</span>
            <span>{graphData.edges.length} 条关系</span>
            {execTime !== null && <span>{Math.round(execTime)} ms</span>}
            {activeTab === "graph" && !!graphData.nodes.length &&
              <><span className="graph-hint">单击查看属性 · 右键展开邻居 · 滚轮缩放</span><span className="graph-touch-hint">轻触查看属性 · 双指缩放</span></>}
          </> : <span>未连接</span>}
        </div>
      </div>
      {connected && detail && (
        <DetailPanel
          key={`${detail.type}:${detail.id}`} detail={detail} setDetail={setDetail} canEdit={canEdit}
          onExpand={() => {
            setActiveTab("graph");
            handleMenuItemClick("expand", { type: detail.type, id: detail.id, x: 0, y: 0 });
          }}
          handleSaveProp={handleSaveProp} handleDeleteProp={handleDeleteProp}
          handleSaveTempEntity={handleSaveTempEntity} handleCancelTempEntity={handleCancelTempEntity}
        />
      )}
    </div>
  );
}
