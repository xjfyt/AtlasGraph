import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import neo4j from "neo4j-driver";
import { databaseError, queryPlan } from "../database.mjs";
import { graphResult } from "../results.mjs";
import { createWebServer, readConfig } from "../server.mjs";

const viewer = { NEO4J_PASSWORD: "test-only" };
const login = { ATLAS_MODE: "login" };

async function serve(t, env, dist) {
  const server = createWebServer(readConfig(env), dist);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port;
  const get = (path) => fetch(base + path);
  const post = (command, body = {}, headers = {}) => fetch(base + "/api/" + command, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { get, post };
}

test("只读部署必须显式提供数据库密码，配置错误直接退出", () => {
  assert.throws(() => readConfig({}), /NEO4J_PASSWORD/);
  assert.throws(() => readConfig({ ATLAS_MODE: "admin" }), /ATLAS_MODE/);
  assert.throws(() => readConfig({ ...login, NEO4J_URI: "http://localhost" }), /NEO4J_URI/);
  assert.throws(() => readConfig({ ...login, ATLAS_MAX_ROWS: "-1" }), /ATLAS_MAX_ROWS/);
  assert.throws(() => readConfig({ ...login, ATLAS_TIMEOUT_MS: "0" }), /ATLAS_TIMEOUT_MS/);
  assert.equal(readConfig({ ...login, ...viewer }).password, undefined);
});

test("静态资源限于构建目录，配置响应和错误信息不泄露内部连接参数", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "atlas-web-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, "assets"));
  await writeFile(join(dir, "index.html"), "AtlasGraph");
  await writeFile(join(dir, "assets", "app-abcd.js"), "test");
  await writeFile(join(dir, ".env"), "private");
  const { get } = await serve(t, viewer, pathToFileURL(dir + "/"));
  assert.equal(await (await get("/")).text(), "AtlasGraph");
  assert.match((await get("/assets/app-abcd.js?v=1")).headers.get("content-type"), /javascript/);
  assert.equal((await get("/.env")).status, 404);
  assert.equal((await get("/assets/%2e%2e%2f.env")).status, 404);
  assert.equal((await get("/healthz")).status, 200);
  const config = await get("/api/config");
  assert.equal(config.headers.get("cache-control"), "no-store");
  assert.deepEqual(await config.json(), { mode: "viewer", database: "neo4j" });
  const err = databaseError(new Error("Cannot reach internal-db"), "viewer");
  assert.doesNotMatch(err.message, /internal-db/);
});

test("浏览器只能提交同源 JSON 请求，并有请求体上限", async (t) => {
  const { post } = await serve(t, viewer);
  assert.equal((await post("connect_db", "{")).status, 400);
  assert.equal((await post("connect_db", "[]")).status, 400);
  assert.equal((await post("connect_db", { payload: "x".repeat(131072) })).status, 413);
  assert.equal((await post("connect_db", {}, { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post("connect_db", {}, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await post("unknown")).status, 404);
});

test("只读模式在访问数据库之前拒绝任意 Cypher、地址和切库", async (t) => {
  const { post } = await serve(t, viewer);
  for (const request of [{ query: "RETURN 1" }, { template: "nodes", query: "RETURN 1" }]) {
    const res = await post("execute_cypher", { request });
    assert.equal(res.status, 403);
    assert.match((await res.json()).error, /只读/);
  }
  assert.equal((await post("connect_db", { request: { uri: "bolt://other" } })).status, 400);
  assert.equal((await post("get_schema_stats", { dbType: "lbug" })).status, 400);
  assert.equal((await post("switch_database", { dbName: "system" })).status, 403);
});

test("登录模式每次数据请求都要求凭据，不能退回共享连接", async (t) => {
  const { post } = await serve(t, { ...login, ...viewer });
  assert.equal((await post("connect_db", { request: { password: "test-only" } })).status, 401);
  assert.equal((await post("execute_cypher", { request: { query: "RETURN 1" } })).status, 401);
  assert.equal((await post("get_schema_stats", {}, { Authorization: "Basic x" })).status, 401);
});

test("模板按参数传值，返回行数受服务端限制", () => {
  const config = readConfig({ ...viewer, ATLAS_MAX_ROWS: "10" });
  const name = "纸质书 ' 样本";
  const plan = queryPlan({ template: "nodes", label: name, limit: 100 }, config);
  assert.equal(plan.query.includes(name), false);
  assert.equal(plan.params.label, name);
  assert.equal(plan.limit, 10);
  assert.equal(plan.params.limit.toNumber(), 11);
  for (const request of [
    { template: "invalid" }, { template: "stats", limit: -1 },
    { template: "search", text: [] }, { template: "neighbors", ids: [] },
  ]) assert.throws(() => queryPlan(request, config), { status: 400 });
});

function records(keys, rows) {
  return {
    keys: async () => keys,
    async *[Symbol.asyncIterator]() {
      for (const row of rows) yield new neo4j.Record(keys, row);
    },
  };
}

test("图谱从嵌套值中提取，反向路径保留边方向，大整数不丢精度", async () => {
  const a = new neo4j.Node(1, ["Person"], { name: "甲" }, "a");
  const b = new neo4j.Node(2, ["Person"], { name: "乙" }, "b");
  const r = new neo4j.Relationship(3, 1, 2, "KNOWS", { weight: neo4j.int(2) }, "r", "a", "b");
  const path = new neo4j.Path(b, a, [new neo4j.PathSegment(b, r, a)]);
  const values = { items: [path, a, b, r, null], size: neo4j.int("9223372036854775807") };
  const graph = await graphResult(records(["data"], [[values], [values]]), 2);
  assert.equal(graph.truncated, false);
  assert.equal(graph.nodes.length, 2);
  assert.deepEqual(graph.edges, [{ id: "r", source: "a", target: "b", label: "KNOWS", properties: { weight: 2 } }]);
  assert.equal(graph.rows[0][0].items[0].nodes[0].id, "b");
  assert.equal(graph.rows[0][0].size, "9223372036854775807");
});

test("超出行数或字节上限时不混入被截断行的节点", async () => {
  const node = new neo4j.Node(1, ["A"], {});
  const values = records(["n"], [[null], [node]]);
  const graph = await graphResult(values, 1);
  assert.equal(graph.truncated, true);
  assert.deepEqual(graph.nodes, []);
  const big = await graphResult(records(["n"], [[[node, "a".repeat(4 * 1024 * 1024)]]]), 1);
  assert.equal(big.truncated, true);
  assert.deepEqual(big.nodes, []);
});

// Opt in only on a disposable test instance. The generated label scopes
// both mutations and cleanup to this run.
test("Neo4j 实例：登录增删改查、共享浏览和结果截断", {
  skip: process.env.ATLAS_TEST_NEO4J !== "1",
}, async (t) => {
  const { NEO4J_URI, NEO4J_USER = "neo4j", NEO4J_PASSWORD, NEO4J_DATABASE } = process.env;
  assert.ok(NEO4J_URI && NEO4J_PASSWORD, "请显式指定测试库地址和密码");
  const env = { NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD, NEO4J_DATABASE };
  const editor = await serve(t, { ...env, ...login, ATLAS_MAX_ROWS: "2" });
  const reader = await serve(t, env);
  const auth = { Authorization: "Basic " + Buffer.from(NEO4J_USER + ":" + NEO4J_PASSWORD).toString("base64") };
  async function ok(response) {
    const res = await response;
    const data = await res.json();
    assert.equal(res.status, 200, data.error);
    return data;
  }
  const run = (query) => ok(editor.post("execute_cypher", { request: { query } }, auth));
  const view = (request) => ok(reader.post("execute_cypher", { request }));
  const label = "AtlasWebTest_" + randomUUID().replaceAll("-", "");
  assert.equal((await ok(editor.post("connect_db", {}, auth))).read_only, false);
  assert.equal((await ok(reader.post("connect_db"))).read_only, true);
  assert.equal((await editor.post("get_schema_stats")).status, 401);
  try {
    const created = await run("CREATE (a:" + label + " {name:'alpha',title:'" + label + "'})" +
      "-[r:" + label + "]->(b:" + label + " {name:'beta'}) RETURN a,r,b");
    assert.equal(created.edges.length, 1);
    const { source, target } = created.edges[0];
    const schema = await ok(reader.post("get_schema_stats"));
    assert.equal(schema.labels.find((v) => v.name === label).count, 2);
    assert.equal(schema.rel_types.find((v) => v.name === label).count, 1);
    assert.equal((await view({ template: "nodes", label })).nodes.length, 2);
    assert.equal((await view({ template: "search", text: label.toLowerCase() })).nodes[0].id, source);
    assert.equal((await view({ template: "relationships", type: label })).edges[0].target, target);
    assert.equal((await view({ template: "neighbors", ids: [target] })).edges[0].source, source);
    const stats = await view({ template: "stats", limit: 1000 });
    assert.deepEqual(stats.rows.find(([name]) => name === label), [label, 2]);
    const result = await run("MATCH (n:" + label + " {name:'beta'}) SET n.name='gamma' RETURN n.name AS name");
    assert.deepEqual(result.rows, [["gamma"]]);
    assert.deepEqual(result.columns, ["name"]);
    const large = await run("UNWIND range(1,10000) AS i RETURN i");
    assert.equal(large.truncated, true);
    assert.deepEqual(large.rows, [[1], [2]]);
    // Truncating the response must neither truncate the write nor hide a
    // write error reported by Neo4j while discarding the rest of the stream.
    const bulk = await run("UNWIND range(1,250) AS i CREATE (n:" + label + " {num:i}) RETURN i");
    assert.equal(bulk.truncated, true);
    const count = "MATCH (n:" + label + ") RETURN count(n) AS total";
    assert.deepEqual((await run(count)).rows, [[252]]);
    const invalid = "UNWIND range(1,250) AS i CREATE (n:" + label + " {num:1 / (i-240)}) RETURN i";
    const failed = await editor.post("execute_cypher", { request: { query: invalid } }, auth);
    assert.equal(failed.status, 400);
    assert.deepEqual((await run(count)).rows, [[252]]);
  } finally {
    await run("MATCH (n:" + label + ") DETACH DELETE n");
  }
  const empty = await view({ template: "nodes", label });
  assert.deepEqual(empty.columns, ["n"]);
  assert.deepEqual(empty.rows, []);
});
