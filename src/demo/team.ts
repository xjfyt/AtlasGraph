import type { BrowseQuery } from "../utils/database";
import type { GraphData } from "../store/graphStore";
import type { SchemaStats } from "../store/dbStore";

// Static, public counterpart of examples/team.cypher. No connection or user data.
// Keep graph identities separate from the database's internal element IDs.
function node(code: string, label: string, name: string, role?: string) {
  return { id: code, properties: { _labels: [label], name, code: "atlas-" + code, ...(role ? {role} : {}) } };
}
const nodes = [
  node("p1", "Person", "林夏", "数据工程师"),
  node("p2", "Person", "周明", "后端工程师"),
  node("p3", "Person", "许溪", "运维工程师"),
  node("t", "Team", "图谱组"),
  node("x", "Project", "星图"), node("y", "Project", "灯塔"),
  node("s1", "Skill", "Cypher"), node("s2", "Skill", "Python"), node("s3", "Skill", "Docker"),
];
const byId = new Map(nodes.map(n => [n.id, n]));
function edge(source: string, label: string, target: string, properties: Record<string, number> = {}) {
  return { id: [source, label, target].join("-"), source, label, target, properties };
}
const edges = [
  ...["p1","p2","p3"].map(id => edge(id,"MEMBER_OF","t")),
  edge("p1", "WORKS_ON", "x", {since:2024}), edge("p2", "WORKS_ON", "x"),
  edge("p2", "WORKS_ON", "y"), edge("p3", "WORKS_ON", "y"),
  edge("p1", "KNOWS", "s1"), edge("p2", "KNOWS", "s2"), edge("p3", "KNOWS", "s3"),
  edge("x", "USES", "s1"), edge("y", "USES", "s3"),
];
function counts(names: string[]) {
  const totals = new Map<string,number>();
  for (const name of names) totals.set(name, (totals.get(name) ?? 0) + 1);
  return [...totals].map(([name,count]) => ({name,count}))
    .sort((a,b) => b.count - a.count || a.name.localeCompare(b.name));
}
const schema: SchemaStats = {
  labels: counts(nodes.flatMap(n => n.properties._labels)), rel_types: counts(edges.map(e => e.label)),
  total_nodes: nodes.length, total_edges: edges.length,
};

export function demoQuery(query: BrowseQuery): GraphData {
  switch (query.template) {
    case "stats":
      return { nodes:[], edges:[], columns:["label","count"], rows:schema.labels.map(l => [l.name,l.count]) };
    case "nodes":
    case "search": {
      const matched = nodes.filter(({ properties: p }) => query.template === "nodes"
        ? !query.label || p._labels.includes(query.label)
        : [p.name, p.code].some(field => field.toLowerCase().includes(query.text.trim().toLowerCase())));
      return { nodes:matched, edges:[], columns:["n"], rows:matched.map(n => [n]) };
    }
    case "neighbors":
    case "relationships": {
      const matched = edges.filter(e => query.template === "neighbors"
        ? query.ids.includes(e.source) || query.ids.includes(e.target)
        : !query.type || e.label === query.type);
      const ids = new Set(matched.flatMap(e => [e.source, e.target]));
      return {
        nodes:nodes.filter(n => ids.has(n.id)), edges:matched, columns:["a","r","b"],
        rows:matched.map(e => [byId.get(e.source), e, byId.get(e.target)]),
      };
    }
    default: throw new Error("在线体验仅提供示例查询。");
  }
}

export function demoCommand(name: string, args: Record<string, unknown>) {
  switch (name) {
    case "config": return {mode:"viewer", database:"团队项目"};
    case "connect_db": return {read_only:true, auto_created:false};
    case "get_schema_stats": return schema;
    case "execute_cypher": return demoQuery(args.request as BrowseQuery);
    default: throw new Error("在线体验不连接外部数据库。");
  }
}
