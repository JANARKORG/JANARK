// Requires the fictional Janark preview on localhost. Delay reads only.
import { chromium } from "playwright";
import { test } from "node:test";
import assert from "node:assert/strict";

const base = "http://localhost:3000";
const cases = [
  ["reports", "reports", "bench", "The bench is in the sun by lunchtime"],
  ["petitions", "demands", "screen", "Add a west-facing screen to the library bus shelter"],
  ["home", "feed", "petition", "Add a west-facing screen to the library bus shelter"],
];

for (const [name, api, first, staleTitle] of cases) {
  test(name + " keeps the newest result after delayed response", {timeout: 25000}, async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ serviceWorkers: "block" });
    page.setDefaultTimeout(6500);
    const home = name === "home";
    const main = page.locator("main").first();
    const held = Promise.withResolvers();
    const release = Promise.withResolvers();
    try {
      await page.route("**/*", async route => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin !== base || req.method() !== "GET") return route.abort();
        if (url.pathname !== "/api/" + api ||
            url.searchParams.get(home ? "type" : "q") !== first) return route.continue();
        const response = await route.fetch();
        held.resolve(await response.text());
        await release.promise;
        await route.fulfill({ response });
      });
      await page.goto(base + "/unreleased" + (home ? "" : "/" + name));
      await main.getByText(staleTitle, {exact: false}).first().waitFor();
      const choose = value => home
        ? main.getByRole("group", { name: "Community feed" }).getByRole("button", { name: value }).click()
        : main.locator("input").first().fill(value);
      await choose(home ? /Petitions/ : first);
      assert.ok((await held.promise).includes(staleTitle), "Missing preview fixture");
      await choose(home ? /Reports/ : "zzznomatch");
      const latest = home ? "The bench is in the sun by lunchtime" : /No (reports|petitions|results|matches)/i;
      await main.getByText(latest).first().waitFor();
      const old = main.getByText(staleTitle, {exact: false}).first();
      await old.waitFor({ state: "hidden" });
      await main.getByText(latest).first().waitFor();
      release.resolve();
      await page.waitForTimeout(900);
      assert.equal(await old.isVisible(), false, "Stale result replaced the newest search");
      assert.ok(await main.getByText(latest).first().isVisible());
    } finally {
      release.resolve();
      await browser.close();
    }
  });
}
