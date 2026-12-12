import test from "node:test";
import assert from "node:assert/strict";
import { matchEntity, matchId, sampleQuery } from "../src/utils/cypher.ts";
import { identifier, toCypherLiteral, parseUserValue } from "../src/utils/dbUtils.ts";

test("identifier quoting includes map keys, labels and relationship types", () => {
  assert.equal(identifier("a`b"), "`a``b`");
  assert.equal(toCypherLiteral({"a`b": 'A"B'}), '{`a``b`: "A\\"B"}');
  assert.match(sampleQuery("neo4j", "relationships", "r`1"), /`r``1`/);
  assert.throws(() => identifier("\\u0060"));
  assert.throws(() => identifier("  "));
});

test("full embedded IDs include table and zero offset, and reject synthetic relationship IDs", () => {
  for (const engine of ["lbug", "kuzu"]) {
    assert.equal(matchId(engine, "n", "3:0"), "id(n) = internal_id(3, 0)");
    assert.throws(() => matchEntity(engine,"edge","0:1-LINK->1:0"));
    assert.match(sampleQuery(engine, "relationships"), /id\(r\) AS atlas_rel_id/);
  }
});

test("Neo4j supports desktop numeric id 0 and Web opaque elementId", () => {
  assert.equal(matchId("neo4j","a","0"), "id(a) = 0");
  assert.equal(matchId("neo4j","b","4:e2:9"), 'elementId(b) = "4:e2:9"');
});

test("editor values preserve leading zeros and allow explicit strings", () => {
  assert.deepEqual(["007", "false", "1", "null", '"null"', '"true"', "[42, 11]"].map(parseUserValue),
    ["007", false, 1, null, "null", "true", [42, 11]]);
});

test("embedded relationship edits match both endpoints and the relationship id", () => {
  const rel = matchEntity("lbug","edge","4:0",{label:"LIVES_IN",source:"1:0",target:"2:0"});
  assert.match(rel, /id\(r\) = internal_id\(4, 0\)/);
  assert.match(rel, /id\(a\) = internal_id\(1, 0\)/);
  assert.match(rel, /id\(b\) = internal_id\(2, 0\)/);
  assert.throws(() => matchEntity("kuzu","edge","0:0"));
  assert.equal(parseUserValue("9007199254740993"), "9007199254740993");
});

import { viewHash, readView } from "../src/utils/share.ts";
test("viewer links encode only a preset and the chosen classification", () => {
  const view = {template:"nodes",label:"团队 & C++"};
  assert.deepEqual(readView(viewHash(view)),view);
  assert.equal(readView("#query=MATCH&password=123"),undefined);
  assert.equal(viewHash({template:"search",text:"private"}),"");
});
