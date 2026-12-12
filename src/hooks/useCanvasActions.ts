import { useGraphStore } from "../store/graphStore";
import { useUIStore } from "../store/uiStore";
import { useDBStore } from "../store/dbStore";
import { friendlyDbError, identifier, parseUserValue, toCypherLiteral } from "../utils/dbUtils";
import { matchEntity, matchId, returnTriple } from "../utils/cypher";
import { mergeGraph, queryDatabase } from "../utils/database";
import { useDatabaseActions } from "./useDatabaseActions";

export function useCanvasActions() {
  const { dbType, mode, engineStates } = useDBStore();
  const graph = useGraphStore();
  const ui = useUIStore();
  const { fetchSchema } = useDatabaseActions();
  const { graphData: data, tempData: temp } = graph;
  const { detail } = ui;
  const { connected, connecting, readOnly } = engineStates[dbType];

  function warnTruncatedWrite(): never {
    discardDraft();
    useGraphStore.setState({stale:true});
    void fetchSchema();
    throw new Error("写入结果超过显示上限，操作可能已经提交，请重新查询，勿直接重试。");
  }

  async function run(action: () => Promise<void>, write = false) {
    const current = useDBStore.getState();
    const state = current.engineStates[dbType];
    if (current.dbType !== dbType || !state.connected || state.connecting || useGraphStore.getState().loading) return;
    if (write && (state.readOnly || useGraphStore.getState().stale)) return;
    graph.setLoading(true);
    graph.setError("");
    try {
      await action();
    } catch (e) {
      graph.setError(friendlyDbError(e));
    } finally {
      graph.setLoading(false);
    }
  }

  function discardDraft() {
    graph.setTempData({nodes:[], edges:[]});
    graph.setDrawingEdgeSource(null);
    ui.setDetail(null);
  }

  function handleCanvasClick() {
    ui.setContextMenu(null);
    discardDraft();
    if (ui.activeTool !== "create_node" || !connected || readOnly) return;
    const id = `temp_node_${Date.now()}`;
    graph.setTempData({ nodes: [{ id, properties: { _labels:["NewEntity"], name:"未保存节点" }, isTemp:true }], edges:[] });
    ui.setActiveTool("pointer");
    ui.setDetail({type:"node", id, labels:["NewEntity"], properties:{}, isTemp:true});
  }

  function handleNodeClick(id: string) {
    ui.setContextMenu(null);
    const node = [...data.nodes, ...temp.nodes].find(n => String(n.id) === id);
    if (!node || node.isTemp) return;
    if (ui.activeTool === "create_edge" && connected && !readOnly) {
      const source = graph.drawingEdgeSource;
      if (!source || source === id) {
        graph.setDrawingEdgeSource(source ? null : id);
        return;
      }
      const edge = {id: `temp_edge_${Date.now()}`, source, target:id, label:"Unassigned", properties:{}, isTemp:true};
      graph.setTempData({nodes:[], edges:[edge]});
      graph.setDrawingEdgeSource(null);
      ui.setActiveTool("pointer");
      ui.setDetail({type:"edge", ...edge});
      return;
    }
    if (detail?.isTemp) discardDraft();
    ui.setDetail({type:"node", id, labels:node.properties?._labels ?? [], properties:node.properties ?? {}});
  }

  function handleEdgeClick(id: string) {
    ui.setContextMenu(null);
    ui.setActiveTool("pointer");
    const edge = data.edges.find(e => String(e.id) === id);
    if (!edge) return;
    if (detail?.isTemp) discardDraft();
    ui.setDetail({...edge, type:"edge", id});
  }

  async function handleMenuItemClick(action: string, target = ui.contextMenu) {
    if (!target || graph.loading || connecting) return;
    const { type, id } = target;
    ui.setContextMenu(null);
    if (action === "add_node" && !readOnly && connected) {
      ui.setActiveTool("create_node");
      return;
    }
    if (action === "clear_canvas") {
      discardDraft();
      graph.setGraphData({nodes:[],edges:[]});
      graph.setExecTime(null);
      return;
    }
    if (type === "canvas") return;
    const edge = data.edges.find(e => String(e.id) === id);
    const hide = () => {
      discardDraft();
      graph.setGraphData({
        truncated: data.truncated,
        nodes: type === "node" && action !== "undo_connect" ? data.nodes.filter(n => String(n.id) !== id) : data.nodes,
        edges: data.edges.filter(e => type === "node" ? String(e.source) !== id && String(e.target) !== id : String(e.id) !== id),
      });
    };
    if (action === "dismiss" || action === "undo_connect") return hide();
    if (action === "delete_db") {
      if (readOnly || !window.confirm(type === "node" ? "将从数据库删除该节点和所有相连关系，无法撤销。确定删除？" : "将从数据库删除这条关系，无法撤销。确定删除？")) return;
      return run(async () => {
        const match = matchEntity(dbType, type, id, edge);
        await queryDatabase(match + (type === "node" ? " DETACH DELETE n" : " DELETE r"));
        hide();
        void fetchSchema();
      }, true);
    }
    if (action === "expand" || action === "show_rels") {
      return run(async () => {
        if (type === "edge" && !edge) return;
        const ids: string[] = type === "node" ? [id] : [edge.source, edge.target];
        const result = await queryDatabase(mode === "desktop"
          ? `MATCH (a)-[r]-(b) WHERE ${ids.map(i => matchId(dbType, "a", i)).join(" OR ")} ${returnTriple(dbType)} LIMIT 50`
          : { template:"neighbors", ids });
        graph.setGraphData(mergeGraph(result, data));
        ui.setDetail(null);
      });
    }
  }

  async function updateProp(key: string, value: unknown) {
    if (!detail || detail.isTemp) return;
    return run(async () => {
      if (key === "_labels") throw new Error("_labels 是图谱元数据，请更换属性名。");
      const { type, id } = detail;
      const variable = type === "node" ? "n" : "r";
      const prop = variable + "." + identifier(key);
      const remove = dbType === "neo4j" && value === null;
      const clause = remove ? "REMOVE " + prop : `SET ${prop} = ${toCypherLiteral(value)}`;
      const match = matchEntity(dbType, type, id, data.edges.find(e => String(e.id) === id));
      const result = await queryDatabase(`${match} ${clause} RETURN ${variable}`);
      const updated = (type === "node" ? result.nodes : result.edges)[0];
      if (!updated && result.truncated) warnTruncatedWrite();
      if (!updated) throw new Error("未找到对应记录，请重新查询。");
      const properties = updated.properties;
      const replace = (v: any) => String(v.id) === id ? {...v,properties} : v;
      graph.setGraphData({
        truncated: data.truncated,
        nodes:type === "node" ? data.nodes.map(replace) : data.nodes,
        edges:type === "edge" ? data.edges.map(replace) : data.edges,
      });
      ui.setDetail({...detail, properties});
    }, true);
  }

  async function handleSaveTempEntity(labelOrType: string, customProps: Record<string, unknown>) {
    if (!detail?.isTemp) return;
    return run(async () => {
      const isNode = detail.type === "node";
      const props = toCypherLiteral(customProps);
      let query: string;
      let endpoints = "";
      if (isNode) {
        const labels = labelOrType.split(",").map(s => s.trim()).filter(Boolean).map(l => ":" + identifier(l)).join("");
        query = `CREATE (n${labels} ${props}) RETURN n`;
      } else {
        if (!detail.source || !detail.target) throw new Error("请先选择两个已保存的节点。");
        const type = identifier(labelOrType.trim());
        endpoints = `(a)-[r:${type}]->(b) WHERE ${matchId(dbType, "a", detail.source)} AND ${matchId(dbType, "b", detail.target)}`;
        query = `MATCH (a), (b) WHERE ${matchId(dbType, "a", detail.source)} AND ${matchId(dbType, "b", detail.target)} CREATE (a)-[r:${type} ${props}]->(b) ${returnTriple(dbType)}`;
      }
      let result = await queryDatabase(query);
      if (result.truncated && !(isNode ? result.nodes : result.edges).length) {
        warnTruncatedWrite();
      }
      if (!(isNode ? result.nodes : result.edges).length) throw new Error("创建未返回实体，请检查端点是否存在。");
      discardDraft();
      void fetchSchema();
      if (!isNode && dbType !== "neo4j") {
        // Embedded databases expose a transaction-local edge id during CREATE.
        result = await queryDatabase(`MATCH ${endpoints} ${returnTriple(dbType)} ORDER BY offset(id(r)) DESC LIMIT 1`);
      }
      graph.setGraphData(mergeGraph(result, data));
      if (isNode) {
        const n = result.nodes[0];
        ui.setDetail({type:"node", id:n.id, labels:n.properties?._labels ?? [], properties:n.properties});
      } else if (result.edges.length) {
        ui.setDetail({...result.edges[0], type:"edge"});
      }
    }, true);
  }

  async function handleGlobalSearch(text: string) {
    const needle = text.trim();
    const matches: string[] = [];
    if (!needle) return matches;
    await run(async () => {
      const literal = toCypherLiteral(needle.toLowerCase());
      const predicate = dbType === "neo4j"
        ? `any(v IN [n.name,n.title,n.filename,n.value,n.code] WHERE toLower(toStringOrNull(v)) CONTAINS ${literal})`
        : `LOWER(n.name) CONTAINS ${literal}`;
      const result = await queryDatabase(mode === "desktop"
        ? `MATCH (n) WHERE ${predicate} RETURN n LIMIT 100`
        : { template:"search", text:needle });
      if (result.nodes.length) {
        graph.setGraphData(mergeGraph(result, data));
        matches.push(...result.nodes.map(n => String(n.id)));
      }
    });
    if (useGraphStore.getState().error) throw new Error(useGraphStore.getState().error);
    return matches;
  }

  return {
    handleNodeClick, handleEdgeClick, handleCanvasClick, handleMenuItemClick, handleGlobalSearch, handleSaveTempEntity,
    handleSaveProp: (key: string, value: string) => updateProp(key, parseUserValue(value)),
    handleDeleteProp: (key: string) => updateProp(key, null),
    handleCancelTempEntity: discardDraft,
    handleNodeRightClick: (id: string, x: number, y: number) => ui.setContextMenu({type:"node",id,x,y}),
    handleEdgeRightClick: (id: string, x: number, y: number) => ui.setContextMenu({type:"edge",id,x,y}),
    handleCanvasRightClick: (x: number, y: number) => ui.setContextMenu({type:"canvas",id:"canvas",x,y}),
  };
}
