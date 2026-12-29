// Uses the isolated preview. No external requests or writes.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { test } from "node:test";

const origin = "http://localhost:3000";
const base = origin + "/unreleased";
async function check(run) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({serviceWorkers:"block"});
    page.setDefaultTimeout(6500);
    await page.route("**/*", r => r.request().method() === "GET" && new URL(r.request().url()).origin === origin
      ? r.continue() : r.abort());
    await run(page, page.locator("main").first());
  } finally {
    await browser.close();
  }
}

for (const [path,term,level,title] of [
  ["reports","bench","city","The bench is in the sun"],
  ["petitions","screen","city","Add a west-facing screen"],
  ["vote","shade","likert","Should shade be a requirement"],
]) {
  test(path + " retains filters after reload and clears them together", () => check(async (page, main) => {
    await page.goto(base + "/" + path);
    const result = main.getByText(title,{exact:false}).first();
    await result.waitFor();
    const field = main.locator("input").first();
    const select = main.locator("select").last();
    await select.selectOption(level);
    await field.pressSequentially(term);
    if (path === "petitions") await main.getByRole("tab",{name:"All",exact:true}).click();
    await page.reload();
    await result.waitFor();
    assert.equal(await field.inputValue(),term);
    assert.equal(await select.inputValue(),level);
    if (path === "petitions") assert.equal(new URL(page.url()).searchParams.get("live"),"0");
    await field.fill("केवल परीक्षण & abc");
    await main.getByText("Clear search").click();
    await result.waitFor();
    assert.equal(new URL(page.url()).searchParams.has("q"),false);
    assert.equal(await select.inputValue(),"");
  }));
}

test("category history and deep-linked feed search", () => check(async (page, main) => {
  await page.goto(base);
  const group = main.getByRole("group",{name:"Community feed"});
  for (const name of [/Petitions/, /Reports/]) await group.getByRole("button",{name}).click();
  await page.goBack();
  await group.getByRole("button",{name:/Petitions/,pressed:true}).waitFor();
  await page.goForward();
  await group.getByRole("button",{name:/Reports/,pressed:true}).waitFor();
  await page.goto(origin + "/feed?q=zzznomatch");
  await main.getByText("No matching community posts.").waitFor();
  await main.getByText("Clear search").click();
  await main.locator("article").first().waitFor();
  assert.equal(new URL(page.url()).searchParams.has("q"),false);
}));

test("discussion hashtag selection and draft restoration", () => check(async (page, main) => {
  await page.route(origin + "/api/hashtags*", route => route.fulfill({
    json: {hashtags:[{tag:"roads",count:3},{tag:"roadwork",count:2}]},
  }));
  await page.goto(base + "/feed/new");
  const input = main.getByRole("combobox",{name:"Hashtags"});
  await input.fill("ro");
  await main.getByRole("option",{name:/roadwork/}).waitFor();
  await input.press("ArrowDown");
  await input.press("ArrowDown");
  const selected = main.getByRole("listbox",{name:"Suggested hashtags"}).getByRole("option",{selected:true});
  assert.equal(await selected.count(),1);
  assert.match(await selected.innerText(), /roadwork/);
  await input.press("Enter");
  await main.getByTitle("Remove #roadwork").waitFor();
  await input.fill("roads");
  await main.getByRole("option",{name:/roads/}).click();
  await main.getByTitle("Remove #roads").waitFor();
  await page.reload();
  await main.getByTitle("Remove #roadwork").waitFor();
  await main.getByTitle("Remove #roads").waitFor();
}));
