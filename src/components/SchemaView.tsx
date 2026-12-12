import { RefreshCw } from "lucide-react";
import { useDBStore } from "../store/dbStore";
import { useGraphStore } from "../store/graphStore";
import { getLabelColor } from "../utils/colors";
import { useDatabaseActions } from "../hooks/useDatabaseActions";

export default function SchemaView() {
  const {schemaStats, engineStates, dbType} = useDBStore();
  const loading = useGraphStore(state => state.loading) || engineStates[dbType]?.connecting;
  const { browse, fetchSchema } = useDatabaseActions();
  if (!engineStates[dbType]?.connected) return null;

  const group = (kind: "nodes" | "relationships", title: string, total: number, entries: {name:string,count:number}[]) => (
    <div className="mb-4">
      <button className="schema-heading" disabled={loading} onClick={() => browse(kind)}>
        {title}<span>{total}</span>
      </button>
      {entries.map(({ name, count }) => (
        <button key={name} className="schema-entry" title={name} onClick={() => browse(kind, name)} disabled={loading}>
          <span className="section-dot" style={{background:kind === "nodes" ? getLabelColor(name) : "var(--text-faint)"}} />
          <span className="truncate">{name}</span>
          <span className="ml-auto text-text-muted tabular-nums">{count}</span>
        </button>
      ))}
    </div>
  );
  return <div className="form-section">
    <div className="form-section-title flex items-center justify-between">
      图谱概览
      <button className="tab-icon-btn" title="刷新概览" onClick={fetchSchema}><RefreshCw /></button>
    </div>
    {schemaStats && <>
      {group("nodes", "所有实体", schemaStats.total_nodes, schemaStats.labels)}
      {group("relationships", "所有关系", schemaStats.total_edges, schemaStats.rel_types)}
      <div className="form-hint">{schemaStats.truncated && "分类列表已截断。"}数字为全库计数。点击一项查看最多 25 条记录。</div>
    </>}
  </div>;
}
