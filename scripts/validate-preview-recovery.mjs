// Requires the isolated local preview. Only local read requests may reach the app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
async function preview(run) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    page.setDefaultTimeout(6500);
    await page.route("**/*", route => {
      const r = route.request();
      return r.method() === "GET" && new URL(r.url()).origin === origin
        ? route.continue() : route.abort();
    });
    await run(page, page.locator("main").first());
  } finally {
    await browser.close();
  }
}

for (const path of ["reports","petitions","vote","share","memes","feed"]) {
  test(path + " keeps the latest draft across immediate reload", () => preview(async (page, main) => {
    await page.goto(origin + "/unreleased/" + path + "/new");
    const input = path === "memes" ? main.getByPlaceholder("Title",{exact:true}) : main.locator("textarea:visible").first();
    await input.fill("First edit");
    await main.getByText("Draft saved", {exact:true}).waitFor();
    await input.fill("Second edit");
    if (path === "memes") await main.getByText("Save draft",{exact:true}).click();
    await page.reload();
    await page.waitForFunction(() => [...document.querySelectorAll("main input, main textarea")]
      .some(el => el.value === "Second edit"));
    assert.equal(await input.inputValue(),"Second edit");
    await input.fill("Before leaving");
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true})));
    await page.goto(origin + "/unreleased");
    await page.goBack();
    await page.waitForFunction(() => [...document.querySelectorAll("main input, main textarea")]
      .some(el => el.value === "Before leaving"));
    assert.equal(await input.inputValue(),"Before leaving");
  }));
}

test("failed draft storage warns until manual retry succeeds", () => preview(async (page, main) => {
  await page.goto(origin + "/unreleased/reports/new");
  const title = main.locator("textarea").first();
  await title.waitFor();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (this === sessionStorage && key.startsWith("janark:draft:")) throw new DOMException("Full","QuotaExceededError");
      original.call(this,key,value);
    };
    window.restoreStorage = () => { Storage.prototype.setItem = original; };
  });
  await title.fill("Keep this text");
  await main.getByText(/Draft not saved/).waitFor();
  await page.waitForTimeout(2000);
  assert.ok(await main.getByText(/Draft not saved/).isVisible());
  await page.evaluate(() => window.restoreStorage());
  await main.getByText("Save draft",{exact:true}).click();
  await main.getByText("Draft saved",{exact:true}).waitFor();
  assert.equal(await title.inputValue(),"Keep this text");
}));

for (const [path, api, title] of [
  ["voices","voices","jn-demo0002"],
  ["memes","memes","The roof has one job"],
  ["reports","reports","The bench is in the sun"],
  ["petitions","demands","Add a west-facing screen"],
  ["vote","proposals","Should shade be a requirement"],
  ["feed","feed","The bench is in the sun"],
  ["","feed","The bench is in the sun"],
]) {
  test((path || "home") + " retries blank and JSON failures without false empty results", () => preview(async (page,main) => {
    let failures = 0;
    await page.route(origin + "/api/" + api + "*", route => {
      if (failures++ === 0) return route.fulfill({status:503,body:""});
      if (failures === 2) return route.fulfill({status:503,json:{error:"Unavailable"}});
      if (failures === 4) {
        const field = ({feed:"posts",voices:"people"})[api] ?? api;
        return route.fulfill({json:{[field]:[{}]}});
      }
      if (failures === 3) return route.fulfill({status:200,json:{}});
      return route.continue();
    });
    await page.goto(origin + "/unreleased" + (path ? "/" + path : ""));
    for (let i=0; i<4; i++) {
      const retry = main.getByRole("button",{name:"Retry", exact:true});
      await retry.waitFor();
      assert.doesNotMatch(await main.innerText(), /No (open votes|reports|petitions|discussions) yet|Nothing trending yet/i);
      const read = page.waitForResponse(r => r.url().startsWith(origin + "/api/" + api));
      await retry.click();
      await read;
    }
    await main.getByText(title,{exact:false}).first().waitFor();
    assert.equal(await main.getByRole("alert").count(),0);
    if (!["reports","petitions","vote"].includes(path)) return;
    assert.equal(await main.locator("select:not([aria-label])").count(),0);
    if (path === "reports") {
      const level = main.getByLabel("Report location level");
      await level.selectOption("town");
      await main.getByText(/No matches/).waitFor();
      await level.selectOption("city");
      await main.getByText(title,{exact:false}).first().waitFor();
    }
    await main.locator("input").first().fill("zzznomatch");
    await main.getByText("Clear search").click();
    await main.getByText(title,{exact:false}).first().waitFor();
  }));
}

test("failed refresh preserves the current filter and the last good list", () => preview(async (page, main) => {
  await page.goto(origin + "/unreleased/reports");
  const search = main.locator("input").first();
  await search.fill("bench");
  const result = main.getByText("The bench is in the sun", {exact:false}).first();
  await result.waitFor();
  await page.waitForFunction(() => document.querySelectorAll("main a[href*='/reports/']:not([href$='/new'])").length === 1);
  await page.route(origin + "/api/reports*", r => r.fulfill({status:429, json:{error:"Busy"}}), {times:1});
  await main.getByRole("button",{name:"Filter",exact:true}).click();
  await main.getByText(/Showing earlier results/).waitFor();
  assert.equal(await search.inputValue(), "bench");
  assert.ok(await result.isVisible());
  await main.getByRole("button",{name:"Retry"}).click();
  await main.getByRole("alert").waitFor({state:"detached"});
  assert.equal(await search.inputValue(), "bench");
  assert.ok(await result.isVisible());
}));

test("Pulse retries blank and malformed responses without presenting false totals", () => preview(async (page, main) => {
  let attempts = 0;
  await page.route("**/api/dashboard*", route => {
    attempts++;
    if (attempts === 1) return route.fulfill({status:503, body:""});
    if (attempts === 2) return route.fulfill({json:{}});
    return route.continue();
  });
  await page.goto(origin + "/unreleased/dashboard");
  const retry = main.getByRole("button", {name:"Retry",exact:true});
  await main.getByText(/Pulse is temporarily unavailable/).waitFor();
  assert.doesNotMatch(await main.innerText(), /No signal|Unexpected end|NaN/);
  await retry.click();
  await page.waitForFunction(() => document.querySelector("main [role=alert] button:enabled"));
  assert.equal(attempts,2);
  await retry.click();
  await main.getByText("Current users",{exact:true}).waitFor();
  assert.equal(await retry.count(),0);
}));
