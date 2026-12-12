import { IconPanelLeft } from "./icons";
import { useUIStore } from "../store/uiStore";
import { useDBStore } from "../store/dbStore";

export default function Header() {
  const { sidebarCollapsed, setSidebarCollapsed } = useUIStore();
  const { mode, dbType, uri, lbugPath, kuzuPath, engineStates, user } = useDBStore();
  const state = engineStates[dbType];
  const instance = dbType === "neo4j" ? uri : dbType === "kuzu" ? kuzuPath : lbugPath;
  const demo = import.meta.env.MODE === "demo";
  const label = demo ? "AtlasGraph 在线体验" : mode === "desktop" ? instance : mode === "viewer" ? "共享图谱" : "AtlasGraph Web";
  return (
    <header className="workspace-header">
      {sidebarCollapsed && <button className="icon-btn" onClick={() => setSidebarCollapsed(false)} title="展开侧边栏">
        <IconPanelLeft />
      </button>}
      <span className="h-2 w-2 rounded-full shrink-0" style={{background:state.connected ? "#16a34a" : "var(--text-faint)"}} />
      <strong className="truncate" title={label}>{label}</strong>
      {dbType === "neo4j" && <span className="soft-chip truncate">{state.selectedDb}</span>}
      {state.connected && dbType === "neo4j" && mode !== "viewer" && <span className="truncate">{user}</span>}
      <span className="ml-auto shrink-0 text-xs text-text-muted">
        {state.connecting ? "正在连接" : state.connected ? state.readOnly ? demo ? "只读示例" : "只读" : dbType === "neo4j" ? "账号权限" : "读写" : "未连接"}
      </span>
      {state.autoCreatedDb && <span className="soft-chip">新建库</span>}
      {demo ? <a className="demo-download" href="https://github.com/xjfyt/AtlasGraph/releases/latest"
        target="_blank" rel="noopener noreferrer">下载客户端</a>
        : <span className="engine-label">{dbType === "lbug" ? "Ladybug" : dbType === "neo4j" ? "Neo4j" : "Kuzu"}</span>}
    </header>
  );
}
