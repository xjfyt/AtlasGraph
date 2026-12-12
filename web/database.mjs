import { isUtf8 } from "node:buffer";
import neo4j from "neo4j-driver";
import { graphResult } from "./results.mjs";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function text(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 512) {
    throw new ApiError(400, "查询参数须为 1 到 512 个字符。");
  }
  return value;
}

// A viewer selects one complete query. No client-provided text is ever
// interpolated into Cypher, including labels and relationship types.
export function queryPlan(request, config) {
  if (Object.hasOwn(request, "query")) {
    if (config.mode !== "login") throw new ApiError(403, "共享只读模式仅允许预设查询。");
    if (typeof request.query !== "string" || !request.query.trim() || request.template != null) {
      throw new ApiError(400, "请提供一条 Cypher 语句。");
    }
    return { query: request.query, params: {}, limit: config.maxRows };
  }

  const requestedLimit = request.limit ?? 25;
  if (!Number.isSafeInteger(requestedLimit) || requestedLimit < 1) {
    throw new ApiError(400, "limit 须为正整数。");
  }
  const limit = Math.min(requestedLimit, config.maxRows);
  const params = { limit: neo4j.int(limit + 1) };
  let query;
  switch (request.template) {
    case "nodes":
      params.label = request.label == null ? null : text(request.label);
      query = "MATCH (n) WHERE $label IS NULL OR $label IN labels(n) RETURN n LIMIT $limit";
      break;
    case "relationships":
      params.type = request.type == null ? null : text(request.type);
      query = "MATCH p=()-[r]->() WHERE $type IS NULL OR type(r) = $type RETURN p LIMIT $limit";
      break;
    case "search":
      params.text = text(request.text).trim();
      query = "MATCH (n) WHERE any(v IN [n.name, n.title, n.filename, n.value, n.code] " +
        "WHERE toLower(toStringOrNull(v)) CONTAINS toLower($text)) RETURN n LIMIT $limit";
      break;
    case "neighbors":
      if (!Array.isArray(request.ids) || request.ids.length < 1 || request.ids.length > 2) {
        throw new ApiError(400, "请选择一到两个节点。");
      }
      params.ids = request.ids.map(text);
      query = "MATCH (n)-[r]-(m) WHERE elementId(n) IN $ids RETURN n, r, m LIMIT $limit";
      break;
    case "stats":
      query = "MATCH (n) UNWIND labels(n) AS label RETURN label, count(*) AS count " +
        "ORDER BY count DESC, label LIMIT $limit";
      break;
    default:
      throw new ApiError(400, "未知的图谱查询模板。");
  }
  return { query, params, limit };
}

const SCHEMA = [
  "CALL { MATCH (n) RETURN count(n) AS total_nodes }",
  "CALL { MATCH ()-[r]->() RETURN count(r) AS total_edges }",
  "CALL { MATCH (n) UNWIND labels(n) AS name WITH name, count(*) AS c",
  "       ORDER BY c DESC, name LIMIT $limit RETURN collect({name:name, count:c}) AS labels }",
  "CALL { MATCH ()-[r]->() WITH type(r) AS name, count(*) AS c",
  "       ORDER BY c DESC, name LIMIT $limit RETURN collect({name:name, count:c}) AS rel_types }",
  "RETURN total_nodes, total_edges, labels, rel_types",
].join("\n");

function basicAuth(header) {
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header ?? "");
  const bytes = match && Buffer.from(match[1], "base64");
  const decoded = bytes && isUtf8(bytes) ? bytes.toString("utf8") : "";
  const split = decoded.indexOf(":");
  if (split < 1 || split === decoded.length - 1) {
    throw new ApiError(401, "请先使用 Neo4j 账户登录。");
  }
  return neo4j.auth.basic(decoded.slice(0, split), decoded.slice(split + 1));
}

export function databaseError(error, mode) {
  if (error instanceof ApiError) return error;
  const code = String(error?.code ?? "");
  if (code.endsWith(".AuthenticationRateLimit")) return new ApiError(429, "登录过于频繁，请稍后再试。");
  if (code.endsWith(".Unauthorized")) {
    return mode === "login"
      ? new ApiError(401, "Neo4j 用户名或密码错误。")
      : new ApiError(503, "共享连接认证失败，请联系管理员。");
  }
  if (code.includes(".Security.")) return new ApiError(403, "Neo4j 账户没有所需权限或需要更新密码。");
  if (code.includes("TimedOut") || code.includes("Timeout")) return new ApiError(504, "查询超时，请缩小查询范围。");
  if (code.endsWith(".DatabaseNotFound")) return new ApiError(503, "配置的 Neo4j 数据库不存在。");
  if (mode === "login" && /^Neo\.ClientError\.(Statement|Schema)\./.test(code)) {
    return new ApiError(400, String(error.message).slice(0, 1200));
  }
  // Never relay connection errors (which can include internal endpoints).
  return new ApiError(503, "Neo4j 暂不可用，请检查服务和连接配置。");
}

export function createDatabase(config, makeDriver = neo4j.driver) {
  const viewer = config.mode === "viewer";
  const openDriver = (auth) => makeDriver(config.uri, auth, {
    connectionTimeout: Math.min(config.timeout, 5000),
    connectionAcquisitionTimeout: config.timeout,
    maxConnectionPoolSize: viewer ? 16 : 1,
    fetchSize: Math.min(config.maxRows + 1, 100),
  });
  // Only the configured viewer has a shared connection pool. A login driver
  // belongs to one HTTP request and its credentials never cross user sessions.
  const shared = viewer ? openDriver(neo4j.auth.basic(config.user, config.password)) : null;

  async function execute(command, body, authorization) {
    const request = body.request ?? {};
    if (typeof request !== "object" || Array.isArray(request)) throw new ApiError(400, "请求格式错误。");
    if (request.uri || request.lbug_path || request.kuzu_path ||
        (request.database && request.database !== config.database) ||
        (body.dbType && body.dbType !== "neo4j") || (request.db_type && request.db_type !== "neo4j")) {
      throw new ApiError(400, "Web 服务仅连接管理员配置的 Neo4j 数据库。");
    }
    if (command === "get_supported_dbs") return ["neo4j"];
    if (command === "disconnect_db") return "已断开连接";
    const auth = viewer ? null : basicAuth(authorization);
    if (command === "list_databases") return [{ name: config.database, is_default: true, status: "online" }];
    if (command === "switch_database") {
      if (body.dbName !== config.database) throw new ApiError(403, "Web 服务不支持切换数据库。");
      return "已选择 " + config.database;
    }
    if (!["connect_db", "get_schema_stats", "execute_cypher"].includes(command)) {
      throw new ApiError(404, "未知操作。");
    }
    const plan = command === "execute_cypher" && queryPlan(request, config);
    const driver = shared ?? openDriver(auth);
    let session;
    try {
      session = driver.session({
        database: config.database,
        defaultAccessMode: viewer ? neo4j.session.READ : neo4j.session.WRITE,
        disableAutoCommitRetries: true,
      });
      const run = (query, params = {}) => session.run(query, params, { timeout: config.timeout });
      if (command === "connect_db") {
        await run("RETURN 1 AS ping");
        return { message: "已连接到 " + config.database, read_only: viewer, auto_created: false };
      }
      if (command === "get_schema_stats") {
        const result = await run(SCHEMA, { limit: neo4j.int(config.maxRows + 1) });
        const stats = result.records[0].toObject();
        const count = ({ name, count }) => ({ name, count: count.toNumber() });
        return {
          total_nodes: stats.total_nodes.toNumber(),
          total_edges: stats.total_edges.toNumber(),
          labels: stats.labels.slice(0, config.maxRows).map(count),
          rel_types: stats.rel_types.slice(0, config.maxRows).map(count),
          truncated: stats.labels.length > config.maxRows || stats.rel_types.length > config.maxRows,
        };
      }
      return await graphResult(run(plan.query, plan.params), plan.limit);
    } finally {
      try {
        await session?.close();
      } finally {
        if (!shared) await driver.close();
      }
    }
  }

  return { execute, close: () => shared?.close() };
}
