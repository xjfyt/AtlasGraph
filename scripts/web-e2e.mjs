// Use only with an isolated database seeded from examples/team.cypher.
// Web requests originate in real Chromium. No database commands are mocked.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createWebServer, readConfig } from "../web/server.mjs";

const env = process.env;
if (env.ATLAS_TEST_NEO4J !== "1" || !env.NEO4J_PASSWORD || !env.NEO4J_URI) {
  throw new Error("请在隔离的演示库上设置 ATLAS_TEST_NEO4J=1、NEO4J_URI 和 NEO4J_PASSWORD。");
}
const browser = await chromium.launch();
const services = [];
const errors = [];
const dir = env.ATLAS_SCREENSHOTS;
if (dir) await mkdir(dir, {recursive:true});
const badge = "atlas-lab-" + Date.now();

async function open(mode, width = 1360, height = 840) {
  const server = createWebServer(readConfig({...env, ATLAS_MODE:mode}));
  services.push(server);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const page = await browser.newPage({viewport:{width,height}, locale:"zh-CN", reducedMotion:"reduce"});
  page.setDefaultTimeout(15000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", event => {
    if (event.type() === "error" && !event.text().includes("Failed to load resource")) errors.push(event.text());
  });
  const url = (mode === "viewer" ? env.ATLAS_VIEWER_URL : env.ATLAS_LOGIN_URL) || `http://127.0.0.1:${server.address().port}`;
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(url).hostname), "E2E requires a local server");
  await page.goto(url);
  const status = page.locator(".result-status");
  const done = async text => {
    await status.getByText(text, {exact:true}).waitFor();
    await page.waitForTimeout(350);
  };
  const shot = async name => {
    if (dir) {
      await page.waitForTimeout(350);
      await page.screenshot({path:`${dir}/${name}.png`, animations:"disabled"});
    }
  };
  const canvas = page.getByLabel("图谱画布");
  const node = async (name, button = "left") => {
    const position = await canvas.evaluate((el, name) => {
      const point = el._cyreg.cy.nodes().find(n => n.data("caption") === name)?.renderedPosition();
      if (!point) throw new Error("找不到 " + name);
      return {x:point.x,y:point.y};
    }, name);
    await canvas.click({position,button});
  };
  const click = name => page.getByRole("button",{name,exact:true}).click();
  return {page, node, done, shot, click, status, canvas};
}

async function checkViewer() {
  const {page, node, done, shot, click} = await open("viewer");
  await done("12 条关系");
  assert.equal(await page.getByLabel("Cypher 查询").count(),0);
  assert.equal(await page.getByTitle("添加节点 (Add Node)").count(),0);
  await shot("overview");
  await page.locator(".schema-entry").filter({hasText:"Person"}).click();
  await done("3 个节点");
  assert.equal(new URL(page.url()).hash, "#nodes=Person");
  await page.reload();
  await done("3 个节点");
  await node("林夏");
  await page.getByText("数据工程师").waitFor();
  await shot("person");
  await click("展开邻居");
  await done("3 条关系");
  await shot("expand");
  await node("林夏","right");
  await page.getByText("隐藏选中节点").waitFor();
  assert.equal(await page.getByText("删除节点").count(),0);
  await shot("context");
  await click("隐藏选中节点");
  await done("0 条关系");
  await click("关系网络");
  await done("12 条关系");
  await page.getByLabel("图谱布局").selectOption("circle");
  await page.getByLabel("搜索全库实体").fill("林夏");
  await click("搜索");
  await page.getByText("匹配 1 个节点").waitFor();
  await shot("search");
  await click("清除搜索");
  await page.getByTitle("色彩调节").click();
  await page.getByText("深色", {exact:true}).click();
  await shot("theme");
  await page.getByTitle("全屏",{exact:true}).click();
  await page.getByTitle("退出全屏").click();
  await page.getByText("浅色", {exact:true}).click();
  await page.getByTitle("查询与连接").click();
  for (const [title, suffix] of [["导出为PNG","png"],["导出表格 CSV","csv"],["导出结果 JSON","json"]]) {
    if (suffix === "csv") {
      await click("标签统计");
      await done("4 行");
      await page.getByText("Project",{exact:true}).last().waitFor();
      await shot("stats");
    }
    if (suffix === "json") {
      await click("RAW");
      await shot("raw");
    }
    const [file] = await Promise.all([page.waitForEvent("download"),page.getByTitle(title).click()]);
    assert.ok(file.suggestedFilename().endsWith("." + suffix));
    const body = await readFile(await file.path());
    if (suffix === "csv") assert.ok(body.toString().includes("Person"));
    if (suffix === "json") assert.equal(JSON.parse(body).rows.length,4);
    if (suffix === "png") assert.equal(body.subarray(1,4).toString(),"PNG");
  }
  await page.close();
  console.log("Viewer: schema, expansion, hide, search, theme, fullscreen, CSV, JSON and PNG passed");
}

async function checkLogin() {
  const {page, node, done, shot, click, canvas} = await open("login");
  const editor = page.getByLabel("Cypher 查询");
  const run = async text => {
    await editor.fill(text);
    const request = page.waitForResponse(res => res.url().endsWith("/api/execute_cypher"));
    await editor.press("Control+Enter");
    return (await request).json();
  };
  await page.getByLabel("用户名").waitFor();
  await shot("login");
  await page.getByLabel("用户名").fill(env.NEO4J_USER || "neo4j");
  await page.getByLabel("密码").fill(env.NEO4J_PASSWORD);
  await click("登录");
  await done("12 条关系");
  await shot("workspace");
  assert.equal((await run("MATCH (p:Person)-[:WORKS_ON]->(x:Project) RETURN p.name AS person, x.name AS project ORDER BY person, project")).rows.length,4);
  await done("4 行");
  await shot("table");
  await page.getByTitle("历史记录").click();
  await shot("history");
  await page.locator("nav").getByTitle("查询与连接").click();
  await run("MATCH (p:Person) RETURN p LIMIT 3");
  await done("3 个节点");
  await page.getByTitle("添加节点 (Add Node)").click();
  await canvas.click({position:{x:130,y:110}});
  const detail = page.locator(".graph-detail");
  await detail.locator("input").fill("Workshop");
  await detail.locator("textarea").fill(JSON.stringify({name:"图谱实践课",code:badge}));
  await shot("create");
  await click("保存进数据库");
  await done("4 个节点");
  await click("添加新属性字段");
  await page.getByPlaceholder("属性名 (Key)").fill("hours");
  await page.getByPlaceholder("属性值 (Value)").fill("2");
  await click("保存新字段");
  await detail.getByText("hours").waitFor();
  await detail.getByText("2",{exact:true}).click();
  await page.getByPlaceholder("属性值 (Value)").fill("3");
  await shot("edit");
  await click("确认修改");
  await detail.getByText("3",{exact:true}).waitFor();
  await page.getByTitle("关闭详情").click();
  await page.waitForTimeout(400);
  await page.getByTitle("添加连线 (Add Relationship)").click();
  await node("林夏");
  await node("图谱实践课");
  await detail.locator("input").fill("ATTENDS");
  await detail.locator("textarea").fill('{"year":2026}');
  await shot("edge");
  await click("保存进数据库");
  await done("1 条关系");
  await shot("created");
  const check = await run(`MATCH (p:Person)-[r:ATTENDS]->(w:Workshop {code:'${badge}'}) RETURN p, r, w`);
  assert.equal(check.nodes.find(n=>n.properties.name === "图谱实践课").properties.hours,3);
  assert.equal(check.edges[0].properties.year,2026);
  await done("2 个节点");
  await node("图谱实践课", "right");
  await shot("remove");
  page.once("dialog", d => d.accept());
  await click("删除节点");
  await done("1 个节点");
  assert.deepEqual((await run(`MATCH (w:Workshop {code:'${badge}'}) RETURN count(w) AS remaining`)).rows,[[0]]);
  await run("MATCH (n RETURN n");
  await page.getByRole("alert").waitFor();
  await shot("error");
  await page.getByTitle("关闭错误提示").click();
  await page.getByText(/上次查询结果/).waitFor();
  assert.equal(await page.getByTitle("导出结果 JSON").count(),0);
  assert.equal(await page.getByTitle("添加节点 (Add Node)").count(),0);
  await run("RETURN 1 AS ok");
  await done("1 行");
  // Search can repopulate a cleared graph without a query duration.
  await run("MATCH (n:Person) RETURN n LIMIT 3");
  await done("3 个节点");
  await canvas.click({position:{x:130,y:110},button:"right"});
  await click("清空当前画布");
  await done("0 个节点");
  await page.getByLabel("搜索全库实体").fill("林夏");
  await click("搜索");
  await done("1 个节点");
  await run("MATCH (n RETURN n");
  await page.getByText(/上次查询结果/).waitFor();
  assert.equal(await page.getByTitle("导出结果 JSON").count(),0);
  assert.equal(await page.getByTitle("添加节点 (Add Node)").count(),0);
  await click("退出登录");
  await page.getByLabel("密码").waitFor();
  assert.equal(await page.getByLabel("密码").inputValue(),"");
  assert.equal(await page.evaluate(()=>localStorage.getItem("cypher-history")),null);
  await page.close();
  console.log("Login: projection, history, node and edge creation, edit, delete, syntax error and logout passed");
}

try {
  await checkViewer();
  await checkLogin();
  const {page, done, shot} = await open("viewer",390,844);
  await done("12 条关系");
  assert.ok((await page.locator("#result-panel-root").boundingBox()).width > 290);
  await shot("mobile");
  assert.deepEqual(errors, []);
  console.log("Mobile viewport and browser exception checks passed");
} catch (error) {
  const page = browser.contexts().at(-1)?.pages()[0];
  if (page) {
    console.error(await page.locator(".result-status, .error-box, .status-banner").allTextContents(), errors);
    if (dir) await page.screenshot({path:`${dir}/failure.png`});
  }
  throw error;
} finally {
  await browser.close();
  for (const service of services) service.close();
  // Even after a failed UI assertion, remove only this run's node and its edges.
  const db = (await import("../web/database.mjs")).createDatabase(readConfig({...env,ATLAS_MODE:"login"}));
  const auth = Buffer.from((env.NEO4J_USER || "neo4j") + ":" + env.NEO4J_PASSWORD).toString("base64");
  try {
    await db.execute("execute_cypher",{request:{query:`MATCH (n:Workshop {code:'${badge}'}) DETACH DELETE n`}}, "Basic " + auth);
  } finally { await db.close(); }
}
