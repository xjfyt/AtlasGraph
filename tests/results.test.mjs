import test from "node:test";
import assert from "node:assert/strict";
import { graphElements } from "../src/components/graphElements.ts";
import { resultCsv, resultTable } from "../src/components/resultData.ts";
import { getLabelColor } from "../src/utils/colors.ts";
import { useGraphStore } from "../src/store/graphStore.ts";

test("node and edge ID 0 coexist; missing endpoints are not sent to the renderer", () => {
  const result = graphElements({
    nodes: [{ id: 0, properties: { _labels: ["Person"], name: "林夏" } }, { id: 1 }],
    edges: [{ id: 0, source: 1, target: 0 }, { id: 4, source: 1, target: null }],
  });
  assert.equal(result.edges.length, 1);
  assert.equal(result.edges[0].data.id, "edge:0");
  assert.equal(result.edges[0].data.source, result.nodes[1].data.id);
  assert.equal(result.edges[0].data.target, result.nodes[0].data.id);
  assert.equal(result.nodes[0].data.id, "node:0");
  assert.equal(result.nodes[0].data.dbId, "0");
  assert.equal(result.nodes[0].data.color, getLabelColor("Person"));
  assert.equal(result.nodes[0].data.caption, "林夏");
});

test("projected rows retain column order, duplicate records, and nulls", () => {
  const data = { nodes: [], edges: [], columns: ["count", "other"], rows: [[0, null], [0, null]] };
  assert.deepEqual(resultTable(data), { columns: data.columns, rows: data.rows });
  assert.deepEqual(resultTable({ ...data, rows: [] }), { columns: data.columns, rows: [] });
});

test("manual graph selections can still be exported without a row projection", () => {
  const edge = { id: "r1", label: "USES", source: "a", target: "b", properties: {} };
  assert.deepEqual(resultTable({ nodes: [], edges: [edge] }).rows, [[edge, "关系", {}]]);
});

test("CSV handles Unicode, quotes, line breaks, formula-like text and numbers", () => {
  const csv = resultCsv({ columns: ["=Label", "文本", "数值", "类型"], rows: [['a,"b"\nc', " +=1", -2, null]] });
  assert.equal(csv, '\uFEFF"\'=Label","文本","数值","类型"\r\n"a,""b""\nc","\' +=1","-2","null"\r\n');
});

test("the viewer stores no queries in localStorage and skips common secret fields", () => {
  const events = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    setItem: () => events.push("write"), removeItem: () => events.push("remove"),
  } });
  try {
    const store = useGraphStore.getState();
    store.addHistory("RETURN 1", 0, 0);
    store.addHistory("RETURN 1", 0, 0);
    store.addHistory("RETURN 'secret' AS password", 0, 0);
    assert.deepEqual(useGraphStore.getState().history.map(h => h.query), ["RETURN 1"]);
    store.clearHistory();
    assert.deepEqual(events, []);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});
