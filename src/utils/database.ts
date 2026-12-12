import { invoke, isTauri } from "@tauri-apps/api/core";
import { useDBStore } from "../store/dbStore";
import type { GraphData } from "../store/graphStore";

export type BrowseQuery =
  | {template: "nodes"; label?: string}
  | {template: "relationships"; type?: string}
  | {template: "neighbors"; ids: string[]}
  | {template: "search"; text: string}
  | {template: "stats"};

export async function command<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (import.meta.env.MODE === "demo") {
    const { demoCommand } = await import("../demo/team");
    return demoCommand(name, args) as T;
  }
  if (isTauri()) return invoke<T>(name, args);
  const { mode, user, password } = useDBStore.getState();
  const headers = new Headers({ "Content-Type": "application/json" });
  const config = name === "config";
  if (!config && mode === "login") {
    if (!window.isSecureContext) throw new Error("请通过 HTTPS 或本机地址登录，以保护数据库凭据。");
    if (!user.trim() || user.includes(":") || !password) throw new Error("请输入有效的用户名和密码。");
    const bytes = new TextEncoder().encode(`${user.trim()}:${password}`);
    headers.set("Authorization", "Basic " + btoa(Array.from(bytes, b => String.fromCharCode(b)).join("")));
  }
  const res = await fetch(`/api/${name}`, {
    method: config ? "GET" : "POST", headers, cache: "no-store", redirect: "error",
    body: config ? undefined : JSON.stringify(args),
  });
  if (!res.headers.get("content-type")?.includes("application/json")) {
    throw new Error("无法访问 AtlasGraph Web 服务，请检查 /api 路由和服务端口。");
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `服务返回 HTTP ${res.status}`);
  return data;
}

export function queryDatabase(input: string | BrowseQuery) {
  const { mode, dbType } = useDBStore.getState();
  if (mode === "viewer" && typeof input === "string") throw new Error("共享视图仅支持预设查询。");
  const request = typeof input === "string" ? { db_type: dbType, query: input } : input;
  return command<GraphData>("execute_cypher", { request });
}

export function mergeGraph(data: GraphData, prev?: GraphData): GraphData {
  const nodes = new Map<string, any>();
  const edges = new Map<string, any>();
  for (const part of [prev, data]) {
    if (!part) continue;
    for (const n of part.nodes) nodes.set(String(n.id), n);
    for (const e of part.edges) edges.set(String(e.id ?? `${e.source}-${e.target}`), e);
  }
  for (const e of edges.values()) {
    for (const id of [e.source, e.target]) {
      if (id != null && !nodes.has(String(id))) {
        nodes.set(String(id), { id, properties: { _labels: ["Unknown"] } });
      }
    }
  }
  // A canvas expansion combines different projections. Drop old tabular rows.
  return { ...(prev ? {truncated: Boolean(prev.truncated || data.truncated)} : data), nodes: [...nodes.values()], edges: [...edges.values()] };
}
