// Local fictional preview only. External navigation, clipboard access and writes are mocked.
import { chromium } from "playwright";
import { test } from "node:test";
import assert from "node:assert/strict";

const origin = "http://localhost:3000";
const cases = ["empty replacement", "late upload", "late paste", "clipboard denied", "stories denied", "popup bounds"];
for (const scenario of cases) {
  test(scenario, { timeout: 22000 }, async () => {
    const browser = await chromium.launch();
    const release = Promise.withResolvers();
    try {
      const page = await browser.newPage({
        viewport: {width: 320, height: 740}, serviceWorkers: "block"
      });
      page.setDefaultTimeout(6500);
      const main = page.locator("main").first();
      const upload = ["empty replacement", "late upload", "late paste"].includes(scenario);
      let attempts = 0;
      await page.addInitScript(() => {
        window.open = () => null;
        window.copyAttempts = 0;
        Object.defineProperty(navigator, "clipboard", { value: {
          writeText: async () => {
            window.copyAttempts++;
            throw new DOMException("Denied", "NotAllowedError");
          }
        }});
      });
      const feed = await (await fetch(origin + "/api/feed?limit=40")).json();
      const url = feed.posts.find(post => post.mediaUrl?.startsWith("/uploads/")).mediaUrl;
      await page.route("**/*", async route => {
        const req = route.request();
        const u = new URL(req.url());
        if (u.origin !== origin) return route.abort();
        if (u.pathname === "/api/auth/me" && upload) {
          return route.fulfill({json:{session:{anonId:"jn-aaaaaaaa", anonymous:true, authenticated:true}}});
        }
        if (u.pathname === "/api/upload") {
          attempts++;
          if (scenario.startsWith("late ")) await release.promise;
          const invalid = [
            {json:{}}, {body:"{"}, {body:"null"}, {json:{url:""}}, {status:204},
            {json:{url:"/uploads/invalid.png"}},
          ];
          return route.fulfill(invalid[attempts-2] ?? {json:{url}});
        }
        return req.method() === "GET" ? route.continue() : route.abort();
      });
      const path = upload ? "/memes/new" : scenario === "stories denied" ? "/vote/pilot-shade-at-bus-stops" : "";
      await page.goto(origin + "/unreleased" + path, {waitUntil:"domcontentloaded"});
      if (upload) {
        const uploadMode = main.getByRole("button",{name:/upload/i}).first();
        if (scenario === "late paste") {
          const field = main.locator('input[type=url]').first();
          await field.focus();
          const started = page.waitForRequest(origin + "/api/upload");
          await field.evaluate(el => {
            const data = new DataTransfer();
            data.items.add(new File(["fixture"],"paste.png",{type:"image/png"}));
            el.dispatchEvent(new ClipboardEvent("paste",{bubbles:true,clipboardData:data}));
          });
          await started;
          await uploadMode.click();
          release.resolve();
          await page.waitForTimeout(450);
          assert.equal(await main.getByText("Uploaded file attached").count(),0);
          assert.ok(await main.locator("input[type=file]").first().isEnabled());
          return;
        }
        await uploadMode.click();
        const file = main.locator('input[type=file]').first();
        const fixture = {name:"preview.png", mimeType:"image/png",
          buffer:Buffer.from(await (await fetch(origin+url)).arrayBuffer())};
        await file.setInputFiles(fixture);
        const attached = main.getByText("Uploaded file attached");
        if (scenario === "empty replacement") {
          await attached.waitFor();
          for (let i=2; i<=7; i++) {
            const response = page.waitForResponse(origin + "/api/upload");
            await file.setInputFiles(fixture);
            await response;
            await main.getByText(/Upload failed|Upload could not be confirmed/).waitFor();
            assert.equal(attempts, i);
            assert.ok(await attached.isVisible(), "Malformed replacement discarded the existing attachment");
          }
        } else {
          await main.getByText("Uploading…").waitFor();
          await main.getByText("Paste link",{exact:true}).click();
          const link = main.locator('input[type=url]').first();
          const selected = "https://example.invalid/selected.png";
          await link.fill(selected);
          release.resolve();
          await page.waitForTimeout(700);
          assert.ok(await link.isVisible(), "Late upload replaced newer link");
          assert.equal(await link.inputValue(), selected);
        }
      } else if (scenario === "stories denied") {
        await main.getByText("Submit vote", {exact:true}).waitFor();
        await main.locator('[aria-label="Stories"]').first().click();
        await page.waitForFunction(() => window.copyAttempts === 1);
        assert.doesNotMatch(await main.innerText(), /Link copied/);
      } else {
        const trigger = main.locator('button[aria-label="Share"]').first();
        await trigger.evaluate(el => el.scrollIntoView({block:"center"}));
        await trigger.click();
        const copy = main.getByText("Copy link",{exact:true}).first();
        if (scenario === "popup bounds") {
          const box = await copy.boundingBox();
          assert.ok(box && box.x >= 0 && box.x + box.width <= 320, "Copy link overflows viewport");
        } else {
          await copy.click();
          await page.waitForFunction(() => window.copyAttempts === 1);
          await page.waitForTimeout(300);
          const manual = main.locator("input[readonly]").first();
          assert.ok((await manual.inputValue()).startsWith(origin + "/"));
          assert.ok(await manual.evaluate(el => document.activeElement === el && el.selectionEnd === el.value.length));
          await page.keyboard.press("Escape");
          assert.ok(await trigger.evaluate(el => document.activeElement === el));
        }
      }
    } finally {
      release.resolve();
      await browser.close();
    }
  });
}
