// Local preview, read-only. Run with node scripts/validate-preview-layout.mjs.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {test} from "node:test";

const root = "http://localhost:3000";
test("header, selected category, filter focus and zoom", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5500);
    await page.route("**/*", r => r.request().method() === "GET" && new URL(r.request().url()).origin === root
      ? r.continue() : r.abort());
    await page.goto(root + "/unreleased?type=discussion");
    const trigger = page.getByRole("button",{name:"Open filters and sort"});
    await page.locator("main article").first().waitFor();
    for (const width of [1440, 390, 360, 320, 640]) {
      await page.setViewportSize({width, height:800});
      if (width === 640) await page.evaluate(() => document.body.style.zoom="2");
      await page.waitForFunction(() => {
        const selected = document.querySelector('main [aria-pressed="true"]');
        if (!selected) return false;
        const box = selected.getBoundingClientRect();
        const group = selected.parentElement.getBoundingClientRect();
        return box.left >= group.left - 1 && box.right <= group.right + 1;
      });
      const rect = await trigger.boundingBox();
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width);
      if (width !== 640) {
        const login = await page.locator("header").getByText("Log in",{exact:true}).boundingBox();
        assert.ok(login.x + login.width <= width+1);
      }
      await trigger.click();
      await page.locator("dialog[open]").waitFor();
      assert.ok(await page.evaluate(() => !!document.activeElement.closest("dialog")));
      const dialog = page.getByRole("dialog", { name: "Filter", exact: true });
      assert.equal(await dialog.count(), 1);
      const first = dialog.getByText("Clear all", { exact: true });
      const last = dialog.getByText("Show results", { exact: true });
      await first.focus();
      await page.keyboard.press("Shift+Tab");
      assert.ok(await last.evaluate(el => el === document.activeElement), "Reverse Tab escaped");
      await page.keyboard.press("Tab");
      assert.ok(await first.evaluate(el => el === document.activeElement), "Tab escaped");
      assert.ok(await page.evaluate(() => !!document.activeElement.closest("dialog")));
      await page.keyboard.press("Escape");
      await page.locator("dialog").waitFor({state:"detached"});
      assert.ok(await trigger.evaluate(el => el === document.activeElement));
    }
  } finally {
    await browser.close();
  }
});
