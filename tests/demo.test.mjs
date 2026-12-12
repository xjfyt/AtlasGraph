import test from "node:test";
import assert from "node:assert/strict";
import { demoCommand, demoQuery } from "../src/demo/team.ts";

test("public demo only exposes the curated team data", () => {
  assert.deepEqual(demoCommand("config", {}), {mode:"viewer", database:"团队项目"});
  assert.equal(demoCommand("connect_db", {}).read_only, true);
  assert.throws(() => demoCommand("execute_cypher", {request:{query:"RETURN 1"}}));
  assert.throws(() => demoCommand("switch_database", {}));
  const all = demoQuery({template:"relationships"});
  assert.equal(all.nodes.length,9);
  assert.equal(all.edges.length,12);
  assert.equal(new Set(all.edges.map(e => e.id)).size,12);
  assert.ok(all.rows.every(([a,r,b]) => r.source === a.id && r.target === b.id));
  assert.deepEqual(demoQuery({template:"stats"}).rows, [["Person",3],["Skill",3],["Project",2],["Team",1]]);
  assert.equal(demoQuery({template:"relationships",type:"WORKS_ON"}).rows.length,4);
  assert.equal(demoQuery({template:"nodes",label:"Person"}).rows.length,3);
  const [lin] = demoQuery({template:"search",text:"ATLAS-P1"}).nodes;
  assert.equal(lin.properties.name,"林夏");
  const neighbors = demoQuery({template:"neighbors",ids:[lin.id]});
  assert.equal(neighbors.edges.length,3);
  assert.equal(neighbors.nodes.length,4);
  assert.equal(demoQuery({template:"search",text:"不存在"}).rows.length,0);
});
