import { useState } from "react";
import { ChartNoAxesColumn, Network, Shapes, Link2 } from "lucide-react";
import { IconSpinner, IconPlay } from "./icons";
import { useGraphStore } from "../store/graphStore";
import { useDBStore } from "../store/dbStore";
import { useDatabaseActions } from "../hooks/useDatabaseActions";

export default function QueryEditor() {
  const [copied, setCopied] = useState(false);
  const { query, setQuery, loading } = useGraphStore();
  const { dbType, engineStates, mode } = useDBStore();
  const { handleExecute, browse } = useDatabaseActions();
  const state = engineStates[dbType];
  const disabled = !state?.connected || loading || state.connecting;
  if (mode === "loading") return null;
  if (mode === "viewer") return (
    <div className="browse-tools">
      <strong>浏览图谱</strong>
      <button disabled={disabled} onClick={() => browse("relationships")}><Network />关系网络</button>
      <button disabled={disabled} onClick={() => browse("nodes")}><Shapes />实体列表</button>
      <button disabled={disabled} onClick={() => handleExecute({template:"stats"})}><ChartNoAxesColumn />标签统计</button>
      <button title="复制当前分类链接，不包含搜索和手动布局" disabled={disabled} onClick={async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt("复制当前分类链接", location.href);
        }
      }}><Link2 />{copied ? "已复制" : "分享"}</button>
    </div>
  );
  const canRun = !disabled && query.trim().length > 0;
  return (
    <div className="bg-bg-card rounded-[10px] border border-border-primary overflow-hidden shrink-0 shadow-sm relative flex items-start">
      <div className="flex items-center gap-1.5 py-3 pl-3.5 pr-0 shrink-0">
        <span className="font-mono text-[12px] font-semibold text-accent bg-accent-bg px-2 py-0.5 rounded truncate max-w-28">
          {dbType === "neo4j" ? state.selectedDb : dbType}
        </span>
        <span className="font-mono font-bold text-[14px] text-accent select-none">$</span>
      </div>
      <textarea aria-label="Cypher 查询"
        className="w-full py-2.5 pr-[60px] pl-2 border-none outline-none resize-y min-h-16 max-h-[36vh] font-mono text-[13px] text-text-code bg-transparent leading-[1.6] h-[80px] placeholder:text-text-faint"
        value={query}
        onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (canRun) void handleExecute(query);
          }
        }}
        placeholder="MATCH (n) RETURN n LIMIT 25" spellCheck={false}
      />
      <button
        className="absolute right-2.5 bottom-2.5 w-[34px] h-[34px] border-none bg-accent text-white rounded-lg cursor-pointer flex items-center justify-center hover:bg-accent-hover disabled:bg-text-faint disabled:cursor-not-allowed [&>svg]:w-4 [&>svg]:h-4"
        onClick={() => handleExecute(query)} disabled={!canRun} aria-label="执行查询"
        title={state.connected ? "执行查询 (Ctrl / ⌘ + Enter)" : "请先连接数据库"}
      >
        {loading ? <IconSpinner /> : <IconPlay />}
      </button>
    </div>
  );
}
