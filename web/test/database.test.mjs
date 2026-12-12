import assert from "node:assert/strict";
import { test } from "node:test";
import neo4j from "neo4j-driver";
import { createDatabase, databaseError } from "../database.mjs";
import { graphResult } from "../results.mjs";
import { readConfig } from "../server.mjs";

const login = readConfig({ ATLAS_MODE: "login", NEO4J_DATABASE: "workspace", ATLAS_TIMEOUT_MS: "3100" });
const viewer = readConfig({ NEO4J_USER: "reader", NEO4J_PASSWORD: "fixture", ATLAS_MAX_ROWS: "1" });
const basic = (credentials) => "Basic " + Buffer.from(credentials).toString("base64");

function stream(values) {
  return {
    async keys() { return ["v"]; },
    async *[Symbol.asyncIterator]() {
      for await (const value of values) yield new neo4j.Record(["v"], [value]);
    },
  };
}

test("共享模式只使用配置的驱动和读会话，拒绝任意查询且不传入访客凭据", async () => {
  let drivers = 0;
  let sessions = 0;
  let closed = 0;
  let released = 0;
  const db = createDatabase(viewer, (uri, auth, config) => {
    drivers++;
    assert.equal(uri, viewer.uri);
    assert.deepEqual(auth, neo4j.auth.basic(viewer.user, viewer.password));
    assert.equal(config.fetchSize, 2);
    return {
      session(options) {
        sessions++;
        assert.equal(options.defaultAccessMode, neo4j.session.READ);
        assert.equal(options.database, viewer.database);
        return {
          run(query, params) {
            assert.match(query, /labels\(n\)/);
            assert.equal(params.label, "Person");
            return stream([1, 2]);
          },
          close() { closed++; },
        };
      },
      close() { released++; },
    };
  });
  await assert.rejects(db.execute("execute_cypher", { request: { query: "RETURN 1" } }), { status: 403 });
  const body = { request: { template: "nodes", label: "Person" } };
  await Promise.all([db.execute("execute_cypher", body, basic("visitor:one")), db.execute("execute_cypher", body)]);
  assert.deepEqual({ drivers, sessions, closed, released }, { drivers: 1, sessions: 2, closed: 2, released: 0 });
  await db.close();
  assert.equal(released, 1);
});

test("并发登录请求单独传递各自账号并释放会话，保留 UTF-8 和密码中的冒号", async () => {
  const log = [];
  const db = createDatabase(login, (uri, auth) => {
    assert.equal(uri, login.uri);
    const lifecycle = [];
    log.push(lifecycle);
    return {
      session(options) {
        assert.equal(options.database, login.database);
        assert.equal(options.disableAutoCommitRetries, true);
        return {
          run(query, params, { timeout }) {
            assert.equal(timeout, login.timeout);
            assert.equal(query, "RETURN 1");
            assert.deepEqual(params, {});
            lifecycle.push("run");
            return stream([auth]);
          },
          close() { lifecycle.push("close session"); },
        };
      },
      close() { lifecycle.push("close driver"); },
    };
  });
  const body = { request: { query: "RETURN 1" } };
  const accounts = [["甲", "a:b"], ["乙", " 示例 密码 "]];
  await Promise.all(accounts.map(async ([user, password]) => {
    const result = await db.execute("execute_cypher", body, basic(user + ":" + password));
    assert.deepEqual(result.rows[0][0], neo4j.auth.basic(user, password));
  }));
  await assert.rejects(db.execute("execute_cypher", body), { status: 401 });
  await assert.rejects(db.execute("execute_cypher", body, basic(new Uint8Array([97, 58, 255]))), { status: 401 });
  assert.equal(log.length, 2);
  for (const calls of log) assert.deepEqual(calls, ["run", "close session", "close driver"]);
});

test("创建会话、拉取记录和关闭会话失败时都释放登录驱动", async () => {
  for (const failure of ["session", "pull", "close"]) {
    let closed = false;
    const db = createDatabase(login, () => ({
      session() {
        if (failure === "session") throw new Error(failure);
        return {
          run() {
            return stream((async function* () {
              yield 1;
              if (failure === "pull") throw new Error(failure);
            })());
          },
          close() { if (failure === "close") throw new Error(failure); },
        };
      },
      close() { closed = true; },
    }));
    await assert.rejects(db.execute("execute_cypher", { request: { query: "RETURN 1" } }, basic("a:b")),
      { message: failure });
    assert.equal(closed, true);
  }
});

test("Schema 分类截断时保留全库计数并显式标记", async () => {
  const db = createDatabase(viewer, () => ({
    session: () => ({
      run(_query, params) {
        assert.equal(params.limit.toNumber(), 2);
        return { records: [{ toObject: () => ({
          total_nodes: neo4j.int(6), total_edges: neo4j.int(0), rel_types: [],
          labels: [{ name: "A", count: neo4j.int(4) }, { name: "B", count: neo4j.int(2) }],
        }) }] };
      },
      close() {},
    }),
    close() {},
  }));
  assert.deepEqual(await db.execute("get_schema_stats", {}), {
    total_nodes: 6, total_edges: 0, labels: [{ name: "A", count: 4 }], rel_types: [], truncated: true,
  });
  await db.close();
});

test("读取上限之外的一条记录后马上关闭迭代器，不提前拉取整个查询", async () => {
  let pulled = 0;
  let returned = false;
  function* range() {
    try {
      while (pulled < 100000) yield ++pulled;
    } finally {
      returned = true;
    }
  }
  const result = await graphResult(stream(range()), 2);
  assert.deepEqual(result.rows, [[1], [2]]);
  assert.equal(result.truncated, true);
  assert.equal(pulled, 3);
  assert.equal(returned, true);
});

test("普通属性映射不被当作驱动类型，大数组与多字节字符串按整行截断", async () => {
  const obj = { __isInteger__: true, values: [false, null, 0, ""] };
  for (const item of [new Int8Array(3 * 1024 * 1024), "图谱".repeat(1024 * 1024)]) {
    const result = await graphResult(stream([obj, item]), 5);
    assert.equal(result.truncated, true);
    assert.deepEqual(result.rows, [[obj]]);
  }
});

test("认证、权限、超时和驱动错误分类不会返回私有连接信息", () => {
  for (const [code, mode, status] of [
    ["Neo.ClientError.Security.Unauthorized", "login", 401],
    ["Neo.ClientError.Security.Unauthorized", "viewer", 503],
    ["Neo.ClientError.Security.Forbidden", "login", 403],
    ["Neo.ClientError.Security.AuthenticationRateLimit", "login", 429],
    ["Neo.ClientError.Transaction.TransactionTimedOut", "login", 504],
    ["Neo.ClientError.Database.DatabaseNotFound", "login", 503],
    ["ServiceUnavailable", "login", 503],
  ]) {
    const error = databaseError({ code, message: "hidden internal address" }, mode);
    assert.equal(error.status, status);
    assert.doesNotMatch(error.message, /hidden/);
  }
});
