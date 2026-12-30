// Run with the local fictional preview. Mock identity, voter reads and all writes.
import { chromium } from "playwright";
import { test } from "node:test";
import assert from "node:assert/strict";

const origin = "http://localhost:3000";
for (const scenario of ["switch", "logout", "previous choice", "server failure", "missing replay flag", "invalid receipt", "false receipt", "204", "lost response", "outage", "guest", "late read", "late write", "returning", "restore", "relogin"]) {
  test("Vote privacy and confirmation / " + scenario, {timeout: 20000}, async () => {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ serviceWorkers: "block" });
      const page = await context.newPage();
      page.setDefaultTimeout(6500);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      const waitForIdentity = async () => {
        const header = page.locator("header").first();
        if (owner) {
          await header.locator('summary[aria-label="Account menu"]').waitFor();
          await header.locator('a[href$="/u/' + owner + '"]').waitFor({state:"attached"});
        } else {
          await header.getByText("Log in", {exact:true}).waitFor();
        }
        assert.deepEqual(errors, []);
      };
      const receipt = ["previous choice", "server failure", "missing replay flag", "invalid receipt", "false receipt", "204", "lost response"].includes(scenario);
      let owner = scenario === "guest" ? null : receipt ? "jn-bbbbbbbb" : "jn-aaaaaaaa";
      const delayed = Promise.withResolvers();
      const release = Promise.withResolvers();
      let reads = 0;
      let offline = scenario === "outage";
      const keys = [];
      let committed = null;
      const session = () => ({anonId: owner, anonymous:true, authenticated:true, hint:"fixture"});
      let writes = 0;
      await context.route("**/*", route => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (req.method() !== "GET") {
          if (req.method() === "POST" && url.pathname.startsWith("/api/votes/")) {
            writes++;
            const body = req.postDataJSON();
            keys.push(body.requestId);
            if (scenario === "late write") {
              delayed.resolve();
              return release.promise.then(() => route.fulfill({json:{ok:true}}));
            }
            if (writes > 1) return route.fulfill({json:{ok:true, replayed:true}});
            if (scenario === "server failure") return route.fulfill({status:503,json:{error:"Unavailable"}});
            if (scenario === "missing replay flag") return route.fulfill({json:{ok:true}});
            if (scenario === "204") return route.fulfill({status:204});
            if (scenario === "lost response") {
              committed = body.choice;
              return route.abort("timedout");
            }
            return route.fulfill({ json: scenario === "false receipt" ? {ok:false} : {} });
          }
          return route.abort();
        }
        if (url.pathname === "/api/auth/me") return route.fulfill(
          owner ? {json:{session:session()}} : {status:401,json:{}});
        if (offline && url.pathname.startsWith("/api/votes/")) return route.fulfill({status:503,body:""});
        if (url.pathname === "/api/votes/me") {
          reads++;
          const choice = scenario === "previous choice" ? "Neutral" : owner === "jn-aaaaaaaa" && scenario !== "late write" ? "Strongly Support" : committed;
          const respond = () => route.fulfill({json:{vote:choice ? {choice} : null}});
          if (scenario === "late read" && reads === 1) {
            delayed.resolve();
            return release.promise.then(respond);
          }
          return respond();
        }
        return route.continue();
      });
      await page.goto(origin + "/unreleased/vote/pilot-shade-at-bus-stops");
      const main = page.locator("main").first();
      const saved = main.getByText("Your vote is saved.", {exact:true});
      await waitForIdentity();
      const submit = main.getByText("Submit vote",{exact:true});
      if (scenario === "guest") {
        await submit.waitFor();
        assert.equal(reads, 0);
        const route = origin + "/api/votes/me";
        assert.equal((await fetch(route)).status,400);
        assert.equal((await fetch(route + "?proposalId=pilot-shade-at-bus-stops")).status,401);
        return;
      }
      if (scenario === "outage") {
        await main.getByText("Voting availability could not be checked.").waitFor();
        await main.getByText("Your previous vote could not be checked.").waitFor();
        assert.equal(await submit.count(),0);
        offline = false;
        await main.getByText("Retry",{exact:true}).click();
        await saved.waitFor();
        await main.getByText("Voting is open.").waitFor();
        return;
      }
      if (scenario === "returning") {
        await saved.waitFor();
        await page.reload();
        await saved.waitFor();
        return;
      }
      if (scenario === "previous choice") await main.getByText("Change vote",{exact:true}).click();
      if (receipt || scenario === "late write") {
        await main.locator('input[type=radio]').first().check();
        await main.getByText("Submit vote",{exact:true}).click();
        if (receipt) {
          await main.getByText(/could not be confirmed/).waitFor();
          assert.equal(await saved.count(), 0);
          await main.getByText("Retry",{exact:true}).click();
          if (scenario === "previous choice") {
            await main.getByText(/previous vote is still on file/).waitFor();
            assert.equal(await saved.count(),0);
          }
          if (scenario !== "lost response") {
            await submit.click();
            assert.ok(keys[0]);
            assert.equal(keys[0],keys[1]);
          }
          await saved.waitFor();
          assert.equal(writes, scenario === "lost response" ? 1 : 2);
          return;
        }
      }
      if (scenario.startsWith("late")) await delayed.promise;
      else await saved.waitFor();
      if (scenario === "restore") {
        owner = "jn-bbbbbbbb";
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true})));
        await waitForIdentity();
        await submit.waitFor();
        assert.equal(await saved.count(),0);
        return;
      }
      const other = await context.newPage();
      await other.goto(origin + "/logo/JanarkNLogoWhite.svg");
      owner = ["logout", "relogin"].includes(scenario) ? null : "jn-bbbbbbbb";
      await other.evaluate(s => {
        if (s) localStorage.setItem("janark_phone_session",JSON.stringify(s));
        else localStorage.removeItem("janark_phone_session");
      }, owner ? session() : null);
      await waitForIdentity();
      release.resolve();
      await submit.waitFor();
      await page.waitForTimeout(400);
      assert.equal(await saved.count(), 0);
      assert.equal(await main.locator("input[type=radio]:checked").count(), 0);
      if (scenario === "relogin") {
        owner = "jn-aaaaaaaa";
        await other.evaluate(s => localStorage.setItem("janark_phone_session", JSON.stringify(s)),session());
        await saved.waitFor();
        assert.ok(reads >= 2);
        return;
      }
      const leaked = (await main.innerText()).includes("You selected: Strongly Support");
      await page.reload();
      await main.getByText("Submit vote",{exact:true}).waitFor();
      assert.equal(await saved.count(), 0, "Fixture did not reset on reload");
      assert.equal(leaked, false, "Previous choice persisted after " + scenario);
    } finally {
      await browser.close();
    }
  });
}
