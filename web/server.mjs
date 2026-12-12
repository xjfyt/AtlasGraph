import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { ApiError, createDatabase, databaseError } from "./database.mjs";

const MAX_REQUEST_BYTES = 128 * 1024;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

export function readConfig(env) {
  const mode = env.ATLAS_MODE ?? "viewer";
  if (!["viewer", "login"].includes(mode)) throw new Error("ATLAS_MODE 须为 viewer 或 login");
  if (mode === "viewer" && !env.NEO4J_PASSWORD) throw new Error("viewer 模式须设置 NEO4J_PASSWORD");
  const uri = env.NEO4J_URI || "bolt://127.0.0.1:7687";
  const url = URL.parse(uri);
  if (!url?.hostname || !/^(bolt|neo4j)(\+s|\+ssc)?:$/.test(url.protocol) || url.username || url.password) {
    throw new Error("NEO4J_URI 须为不含用户名和密码的 Bolt 或 Neo4j 地址");
  }
  function integer(key, fallback, max) {
    const n = Number(env[key] ?? fallback);
    if (!Number.isSafeInteger(n) || n < 1 || n > max) throw new Error(key + " 须为 1 到 " + max + " 的整数");
    return n;
  }
  return {
    host: env.HOST || "127.0.0.1",
    port: integer("PORT", 8080, 65535),
    mode,
    uri,
    database: env.NEO4J_DATABASE?.trim() || "neo4j",
    user: env.NEO4J_USER || "neo4j",
    password: mode === "viewer" ? env.NEO4J_PASSWORD : undefined,
    maxRows: integer("ATLAS_MAX_ROWS", 1000, 10000),
    timeout: integer("ATLAS_TIMEOUT_MS", 15000, 120000),
  };
}

async function readJson(req) {
  if (req.headers["sec-fetch-site"] === "cross-site") throw new ApiError(403, "仅允许同源请求。");
  if (req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "请求格式须为 application/json。");
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > MAX_REQUEST_BYTES) {
      req.resume();
      throw new ApiError(413, "请求内容不能超过 128 KiB。");
    }
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(400, "无法解析 JSON 请求。");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "请求体须为 JSON 对象。");
  return body;
}

function sendJson(res, payload, status = 200) {
  const json = JSON.stringify(payload);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(json);
}

async function serveFile(path, res, dist) {
  const file = path === "/" ? "index.html" : path.slice(1);
  const type = TYPES[extname(file)];
  if (!type || !/^(index\.html|favicon\.png|assets\/[\w.-]+)$/.test(file)) {
    throw new ApiError(404, "资源不存在。");
  }
  const data = await readFile(new URL(file, dist)).catch(() => {
    throw new ApiError(404, "未找到前端资源，请确认已运行 npm run build。");
  });
  res.setHeader("Content-Type", type);
  if (file.startsWith("assets/")) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.end(data);
}

export function createWebServer(config, dist = new URL("../dist/", import.meta.url)) {
  const db = createDatabase(config);
  let active = 0;
  const server = createServer({ requestTimeout: 30000, headersTimeout: 15000 }, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", [
      "default-src 'self'", "worker-src 'self' blob:", "img-src 'self' data: blob:",
      "style-src 'self' 'unsafe-inline'", "frame-ancestors 'none'", "base-uri 'none'", "object-src 'none'",
    ].join("; "));
    try {
      const path = req.url.split("?")[0];
      if (req.method === "GET" || req.method === "HEAD") {
        if (path === "/healthz") return sendJson(res, { status: "ok" });
        if (path === "/api/config") return sendJson(res, { mode: config.mode, database: config.database });
        await serveFile(path, res, dist);
        return;
      }
      if (req.method !== "POST" || !path.startsWith("/api/")) throw new ApiError(405, "不支持此请求方式。");
      const body = await readJson(req);
      if (active >= 32) throw new ApiError(503, "当前请求较多，请稍后再试。");
      active++;
      try {
        const result = await db.execute(path.slice(5), body, req.headers.authorization);
        sendJson(res, result);
      } finally {
        active--;
      }
    } catch (error) {
      const { status, message } = databaseError(error, config.mode);
      sendJson(res, { error: message }, status);
    }
  });
  server.once("close", () => db.close());
  return server;
}

if (import.meta.filename === process.argv[1]) {
  const config = readConfig(process.env);
  const server = createWebServer(config);
  server.listen(config.port, config.host, () => {
    console.log("AtlasGraph Web (%s) http://%s:%d", config.mode, config.host, config.port);
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => server.close());
}
