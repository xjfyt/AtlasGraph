import { toCypherLiteral, identifier } from "./dbUtils.ts";

export function matchId(engine: string, variable: string, id: string) {
  if (engine === "neo4j") {
    if (/^\d+$/.test(id)) return `id(${variable}) = ${id}`;
    return `elementId(${variable}) = ${toCypherLiteral(id)}`;
  }
  const pair = /^(\d+):(\d+)$/.exec(id);
  if (!pair) throw new Error("缺少内部 ID，请重新查询：MATCH (a)-[r]->(b) RETURN a,r,b,id(r) AS atlas_rel_id");
  return `id(${variable}) = internal_id(${pair[1]}, ${pair[2]})`;
}

export function matchEntity(engine: string, type: "node" | "edge", id: string, edge?: {label: string; source: string; target: string}) {
  if (type === "node") return `MATCH (n) WHERE ${matchId(engine, "n", id)}`;
  const relId = matchId(engine, "r", id);
  if (engine === "neo4j") return `MATCH ()-[r]->() WHERE ${relId}`;
  if (!edge?.label || !edge.source || !edge.target) throw new Error("缺少关系端点，请先重新查询。");
  return `MATCH (a)-[r:${identifier(edge.label)}]->(b) WHERE ${relId} AND ${matchId(engine, "a", edge.source)} AND ${matchId(engine, "b", edge.target)}`;
}

export function returnTriple(engine: string) {
  return "RETURN a, r, b" + (engine === "neo4j" ? "" : ", id(r) AS atlas_rel_id");
}

export function sampleQuery(engine: string, kind: "nodes" | "relationships", name?: string) {
  const label = name ? ":" + identifier(name) : "";
  if (kind === "nodes") return `MATCH (n${label}) RETURN n LIMIT 25`;
  return `MATCH (a)-[r${label}]->(b) ${returnTriple(engine)} LIMIT 25`;
}
