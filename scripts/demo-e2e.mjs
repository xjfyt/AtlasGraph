// Test the actual Pages build at its project subpath, without a database.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  mode: "demo", base: "/AtlasGraph/", build: {outDir:"dist-demo"},
  preview: {host:"127.0.0.1", port:0, strictPort:true},
});
const browser = await chromium.launch();
try {
  const url = server.resolvedUrls.local[0];
  const errors = [];
  for (const width of [1360,390]) {
    const page = await browser.newPage({viewport:{width,height:860},locale:"zh-CN"});
    page.setDefaultTimeout(15000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      if (!request.url().startsWith(url) && !request.url().startsWith("blob:")) errors.push(request.url());
    });
    page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
    const done = text => page.locator(".result-status").getByText(text,{exact:true}).waitFor();
    const click = name => page.getByRole("button",{name,exact:true}).click();
    await page.goto(url);
    await done("12 条关系");
    await page.getByText("AtlasGraph 在线体验").waitFor();
    assert.equal(await page.locator("input[type=password],textarea").count(),0);
    assert.equal(await page.locator("nav img").evaluate(img => img.naturalWidth > 0),true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
    if (process.env.ATLAS_SCREENSHOTS) {
      await page.waitForTimeout(600);
      await page.screenshot({path:process.env.ATLAS_SCREENSHOTS+"/demo-"+width+".png"});
    }
    if(width < 760) await page.getByTitle("查询与连接").click();
    await page.locator(".schema-entry").filter({hasText:"Person"}).click();
    await done("3 个节点");
    assert.equal(new URL(page.url()).hash,"#nodes=Person");
    await page.reload();
    await done("3 个节点");
    await click("Table");
    await click("林夏");
    await page.getByText("数据工程师",{exact:true}).waitFor();
    await click("展开邻居");
    await done("3 条关系");
    await click("标签统计");
    await done("4 行");
    assert.equal(await page.locator(".data-table tbody tr").count(),4);
    await click("关系网络");
    await done("12 条关系");
    await page.getByLabel("搜索全库实体").fill("林夏");
    await click("搜索");
    await page.getByText("匹配 1 个节点").waitFor();
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log("Demo: static subpath, no external requests, relationships, shared links, details, statistics and search passed.");
} finally {
  await browser.close();
  await server.close();
}
