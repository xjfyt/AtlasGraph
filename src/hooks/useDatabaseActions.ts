import { readView, viewHash } from "../utils/share";
import { type DatabaseItem, type SchemaStats, useDBStore } from "../store/dbStore";
import { useGraphStore } from "../store/graphStore";
import { useUIStore } from "../store/uiStore";
import { friendlyDbError } from "../utils/dbUtils";
import { command, mergeGraph, queryDatabase, type BrowseQuery } from "../utils/database";
import { sampleQuery } from "../utils/cypher";

type ConnectResponse = { message: string; read_only: boolean; auto_created: boolean };
const db = useDBStore.getState;
const graph = useGraphStore.getState;
const ui = useUIStore.getState;

// One workspace shared by all control surfaces. A previous engine's responses
// must never replace the selection or data of the active database.
let workspace = 0;
let schemaVersion = 0;
let booting: Promise<void> | undefined;

function resetView() {
  workspace++;
  db().resetSchema();
  useGraphStore.setState({
    graphData: { nodes: [], edges: [] }, tempData: { nodes: [], edges: [] },
    error: "", stale: false, loading: false, execTime: null, drawingEdgeSource: null,
  });
  useUIStore.setState({ detail: null, contextMenu: null, activeTool: "pointer", activeTab: "graph" });
}

async function fetchSchema() {
  const version = workspace;
  const seq = ++schemaVersion;
  const { dbType, engineStates } = db();
  if (!engineStates[dbType]?.connected) return;
  try {
    const stats = await command<SchemaStats>("get_schema_stats", { dbType });
    if (workspace !== version || seq !== schemaVersion) return;
    if (stats.labels.length || stats.rel_types.length) db().updateEngineState(dbType, {autoCreatedDb:false});
    useDBStore.setState({
      schemaStats: stats, schemaLabels: stats.labels.map(l => l.name), schemaRelTypes: stats.rel_types.map(t => t.name),
    });
  } catch (e) {
    if (workspace === version && seq === schemaVersion) {
      db().resetSchema();
      db().updateEngineState(dbType, {connectMsg: {ok: false, text: "无法读取概览：" + friendlyDbError(e)}});
    }
  }
}

async function handleExecute(input: string | BrowseQuery, initial = false) {
  const { dbType, engineStates, mode } = db();
  if (graph().loading || (!initial && engineStates[dbType]?.connecting) || !engineStates[dbType]?.connected || (typeof input === "string" && !input.trim())) return;
  const version = workspace;
  const start = performance.now();
  graph().setLoading(true);
  graph().setError("");
  try {
    let result = await queryDatabase(input);
    if (workspace !== version) return;
    if (initial && !(typeof input === "object" && (input.template !== "relationships" || input.type)) && !result.nodes.length && !result.edges.length) {
      input = mode === "viewer" ? {template:"nodes"} : sampleQuery(dbType, "nodes");
      result = await queryDatabase(input);
      if (workspace !== version) return;
    }
    const data = mergeGraph(result);
    if (mode === "viewer" && typeof input !== "string") {
      history.replaceState(null, "", location.pathname + viewHash(input));
    }
    useGraphStore.setState({
      graphData: data, stale: false, tempData: { nodes: [], edges: [] }, drawingEdgeSource: null, execTime: performance.now() - start,
    });
    useUIStore.setState({
      activeTab: (initial && !data.rows?.length) || data.nodes.length || data.edges.length || !data.columns?.length ? "graph" : "table",
      detail: null, contextMenu: null, activeTool: "pointer",
    });
    if (typeof input === "string") {
      if (!initial) graph().addHistory(input, data.nodes.length, data.edges.length);
      else graph().setQuery(input);
      if (/\b(CREATE|MERGE|DELETE|REMOVE|SET|DROP|COPY)\b/i.test(input)) void fetchSchema();
    }
  } catch (e) {
    if (workspace === version) {
      useUIStore.setState({ detail: null, contextMenu: null, activeTool: "pointer" });
      const { graphData, execTime } = graph();
      const hasResult = execTime !== null || Boolean(graphData.nodes.length || graphData.edges.length || graphData.rows?.length || graphData.columns?.length);
      useGraphStore.setState({
        error: friendlyDbError(e), stale: hasResult,
        tempData: {nodes:[],edges:[]}, drawingEdgeSource: null,
      });
    }
  } finally {
    if (workspace === version) graph().setLoading(false);
  }
}

function browse(kind: "nodes" | "relationships", name?: string, initial = false) {
  const { dbType, mode } = db();
  if (graph().loading) return;
  if (window.innerWidth <= 760) ui().setSidebarCollapsed(true);
  if (mode === "viewer") {
    return handleExecute(kind === "nodes" ? {template:kind,label:name} : {template:kind,type:name}, initial);
  }
  try {
    const query = sampleQuery(dbType, kind, name);
    graph().setQuery(query);
    return handleExecute(query, initial);
  } catch (e) { graph().setError(friendlyDbError(e)); }
}

async function preview() {
  const linkedView = db().mode === "viewer" && readView(location.hash);
  if (window.innerWidth <= 760) ui().setSidebarCollapsed(true);
  await Promise.all([fetchSchema(), linkedView ? handleExecute(linkedView, true) : browse("relationships", undefined, true)]);
}

function switchEngine(engine: string) {
  if (engine === db().dbType || graph().loading || db().engineStates[db().dbType].connecting) return;
  resetView();
  db().setDbType(engine);
  graph().setQuery(sampleQuery(engine, "relationships"));
  if (db().engineStates[engine].connected) void preview();
}

async function handleConnect() {
  const store = db();
  const { dbType: engine, mode, updateEngineState: patch } = store;
  const state = store.engineStates[engine];
  if (state.connecting || graph().loading || mode === "loading") return;
  const desktop = mode === "desktop";
  patch(engine, {connecting: true, connectMsg: null});
  try {
    if (state.connected) {
      if (desktop) await command("disconnect_db", { dbType: engine });
      resetView();
      store.setPassword("");
      if (!desktop) {
        graph().clearHistory();
        graph().setQuery(sampleQuery(engine, "relationships"));
        store.setUser("");
        ui().setActiveNav("database");
      }
      patch(engine, {connected:false, readOnly:false, autoCreatedDb:false, databases:[]});
      return;
    }
    const database = engine === "neo4j" ? state.selectedDb.trim() || "neo4j" : "default";
    const resp = await command<ConnectResponse>("connect_db", desktop ? {
      request: {
        db_type: engine, is_neo4j: engine === "neo4j", database, read_only: state.openReadOnly,
        ...(engine === "neo4j" ? {uri: store.uri.trim(), user: store.user.trim(), password: store.password}
          : engine === "lbug" ? {lbug_path: store.lbugPath} : {kuzu_path: store.kuzuPath}),
      },
    } : {});
    resetView();
    patch(engine, {
      connected: true, readOnly: mode === "viewer" || resp.read_only,
      autoCreatedDb: resp.auto_created, selectedDb: database, databases: [],
    });
    if (desktop && engine === "neo4j") {
      store.setPassword("");
      try {
        const databases = await command<DatabaseItem[]>("list_databases", { dbType: engine });
        patch(engine, {databases});
      } catch (e) {
        patch(engine, {connectMsg: {ok:false, text:"已连接，无法列出其他数据库：" + friendlyDbError(e)}});
      }
    }
    if (!resp.auto_created) await preview();
    else graph().setQuery(sampleQuery(engine, "nodes"));
  } catch (e) {
    patch(engine, {connectMsg:{ok:false,text:friendlyDbError(e)}});
  } finally {
    patch(engine, {connecting:false});
  }
}

async function handleDbSwitch(dbName: string) {
  const { dbType, engineStates, updateEngineState: patch } = db();
  if (graph().loading || engineStates[dbType].connecting || dbName === engineStates[dbType].selectedDb) return;
  patch(dbType, {connecting:true, connectMsg:null});
  try {
    await command("switch_database", { dbType, dbName });
    resetView();
    patch(dbType, {selectedDb: dbName});
    await preview();
  } catch (e) {
    patch(dbType, {connectMsg:{ok:false,text:friendlyDbError(e)}});
  } finally { patch(dbType, {connecting:false}); }
}

async function start() {
  if (db().mode === "desktop") {
    await command("show_window");
    const dbs = await command<string[]>("get_supported_dbs");
    db().setSupportedDbs(dbs);
    if (dbs.length && !dbs.includes(db().dbType)) switchEngine(dbs[0]);
    return;
  }
  const { mode, database } = await command<{ mode:"viewer" | "login"; database:string }>("config");
  if (!["viewer", "login"].includes(mode) || !database) throw new Error("Web 配置无效。");
  useDBStore.setState({mode, dbType:"neo4j", supportedDbs:["neo4j"]});
  db().updateEngineState("neo4j", {selectedDb:database});
  if (mode === "viewer") await handleConnect();
}

export function initialize() {
  booting ??= start().catch(e => {
    graph().setError(friendlyDbError(e));
    booting = undefined;
  });
  return booting;
}

export function useDatabaseActions() {
  return { handleConnect, handleDbSwitch, fetchSchema, handleExecute, switchEngine, browse };
}
