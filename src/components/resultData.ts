import type { GraphData } from "../store/graphStore";

export function resultTable(data: GraphData): { columns: string[]; rows: unknown[][] } {
  // An empty result with known columns is distinct from a canvas assembled by hand.
  if (data.columns?.length && data.rows) return { columns: data.columns, rows: data.rows };
  return {
    columns: ["对象", "类型", "属性"],
    rows: [
      ...data.nodes.map(node => [node, "节点", node.properties]),
      ...data.edges.map(edge => [edge, "关系", edge.properties]),
    ],
  };
}

export function cellText(value: unknown): string {
  if (value == null) return "null";
  return typeof value === "string" ? value : JSON.stringify(value);
}

function csvField(value: unknown): string {
  let text = cellText(value);
  // Excel may interpret strings (including column names) beginning with '=' as formulas.
  if (typeof value === "string" && /^(?:[\t\r\n]|\s*[=+@\-])/u.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function resultCsv(table: ReturnType<typeof resultTable>): string {
  return "\uFEFF" + [table.columns, ...table.rows]
    .map(row => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}
