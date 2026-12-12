import type { BrowseQuery } from "./database";

export function viewHash(input: BrowseQuery) {
  const params = new URLSearchParams();
  if (input.template === "nodes") params.set("nodes", input.label ?? "");
  else if (input.template === "relationships") params.set("relationships", input.type ?? "");
  else if (input.template === "stats") params.set("stats", "1");
  else return "";
  return "#" + params;
}

// Never parse credentials or query text from shared links.
export function readView(hash: string): BrowseQuery | undefined {
  const params = new URLSearchParams(hash.slice(1));
  for (const key of ["nodes","relationships","stats"]) {
    const value = params.get(key);
    if (value == null || value.length > 512) continue;
    if (key === "nodes") return {template:"nodes", label:value || undefined};
    if (key === "relationships") return {template:"relationships", type:value || undefined};
    if (value === "1") return {template:"stats"};
  }
}
