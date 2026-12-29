import assert from "node:assert/strict";
import { chromium } from "playwright";

// The local app serves the UI. No real SMS, account, telemetry or write requests.
const base = new URL(process.env.BASE_URL || "http://localhost:3000");
if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)) throw new Error("Use a local UI server");
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  let owner = null;
  const identity = () => ({ anonId: owner, anonymous: true, authenticated: true, hint: "test" });
  await context.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname === "/api/auth/me") {
      return route.fulfill({ status: owner ? 200 : 401, json: owner ? { session: identity() } : {} });
    }
    if (url.pathname === "/api/reports" && request.headers()["idempotency-key"]) {
      return route.fulfill({ json: { reportId: "fixture", removed: false } });
    }
    if (url.pathname.startsWith("/api/") || request.method() !== "GET") return route.fulfill({ json: {} });
    return route.continue();
  });
  await page.goto(new URL("/unreleased/reports/new", base).href, { waitUntil: "domcontentloaded" });
  const title = page.locator('textarea[placeholder^="Water has"]');
  const waitForDraft = value => page.waitForFunction(expected =>
    Object.values(sessionStorage).some(item => item.includes(expected)), value);
  await title.fill("guest fixture");
  await waitForDraft("guest fixture");
  owner = "jn-aaaaaaaa";
  await page.evaluate(session => {
    localStorage.setItem("janark_phone_session", JSON.stringify(session));
    window.dispatchEvent(new CustomEvent("janark:session-verified", { detail: session }));
  }, identity());
  await page.waitForFunction(() => Object.keys(sessionStorage).some(k => k.includes("account:jn-aaaaaaaa")));
  assert.equal(await title.inputValue(), "guest fixture");
  await title.fill("private A");
  await waitForDraft("private A");
  await page.evaluate(() => {
    sessionStorage.setItem("janark:draft:v2:account:jn-aaaaaaaa:janark-report-draft-v1:pending", "fixture-request-12345");
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("View report", { exact: true }).first().waitFor();
  assert.equal(await title.inputValue(), "private A");

  const other = await context.newPage();
  await other.goto(new URL("/api/auth/me", base).href);
  owner = "jn-bbbbbbbb";
  await other.evaluate(s => localStorage.setItem("janark_phone_session", JSON.stringify(s)), identity());
  await page.waitForFunction(() => Object.keys(sessionStorage).some(k => k.includes("account:jn-bbbbbbbb")));
  assert.equal(await title.inputValue(), "");
  assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes("jn-aaaaaaaa")), false);
  assert.equal(await page.getByText("View report", { exact: true }).count(), 0);
  await title.fill("private B");
  await waitForDraft("private B");
  owner = null;
  await other.evaluate(() => localStorage.removeItem("janark_phone_session"));
  await page.waitForFunction(() => Object.keys(sessionStorage).some(k => k.includes("draft:v2:guest:")));
  assert.equal(await title.inputValue(), "");
  assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes("private B")), false);
  console.log("Guest handoff, receipt recovery, account switch and logout passed");
} finally {
  await browser.close();
}
