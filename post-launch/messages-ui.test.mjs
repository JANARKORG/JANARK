import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";

const origin =
  "http://localhost:" + Number(process.env.PARTICIPATION_PORT || 3317);
const dir = "docs/screenshots/communication";
mkdirSync(dir, { recursive: true });
async function post(c, data, status = 200, route = "communication") {
  const r = await c.request.post(origin + "/api/" + route, {
    headers: { Origin: origin },
    data,
    maxRedirects: 0,
  });
  const b = await r.json();
  assert.equal(
    r.status(),
    status,
    route + " " + data.op + " " + (b.code || b.error || "")
  );
  return b;
}
async function login(c, phone) {
  const { devCode } = await post(c, { phone }, 200, "auth/phone/request");
  assert.ok(devCode);
  return (await post(c, { phone, code: devCode }, 200, "auth/phone/verify"))
    .session.anonId;
}
test("inbox, requests, docks, history, retry and responsive messaging", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const [me, ...people] = await Promise.all(
    Array.from({ length: 5 }, () =>
      browser.newContext({ viewport: { width: 1280, height: 840 } })
    )
  );
  const base = Number(process.env.TEST_CONTACT_START || 51);
  const phone = (n) => String(base + n).padStart(10, "0");
  const peer = await login(me, phone(0));
  const threads = [],
    names = [];
  for (const [i, c] of people.entries()) {
    const name = await login(c, phone(i + 1));
    const { thread } = await post(c, {
      op: "send",
      peer,
      text: [
        "Can we walk the crossing together on Sunday?",
        "I shared the shelter plan with our neighbours.",
        "The ward meeting starts at six.",
        "Can I join the walk?",
      ][i],
      retry: randomUUID(),
    });
    names.push(name);
    threads.push(thread);
    if (i === 3) break;
    await post(me, { op: "accept", thread });
    await post(me, {
      op: "send",
      peer: name,
      text: [
        "Yes, let’s meet at the library.",
        "Thanks for sharing the plan.",
        "I’ll bring the survey notes.",
      ][i],
      retry: randomUUID(),
    });
  }
  const page = await me.newPage();
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const one = (s) => page.locator(s).first();
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page.evaluate(() =>
        Array.from(
          document.querySelectorAll("main,.dm,.dm-thread,.dm-scroll")
        ).every((el) => el.scrollWidth <= el.clientWidth + 1)
      )
    );
    await page.screenshot({ path: dir + "/" + name + ".png" });
  };
  await page.goto(origin + "/unreleased");
  const icon = one('a[title="Messages"]');
  await icon.waitFor();
  assert.equal(
    await icon.getAttribute("aria-label"),
    "Messages, " +
      (await post(me, { op: "summary" })).messages +
      " unread conversations"
  );
  await icon.press("Enter");
  await one(".dm-panel .dm-row").waitFor();
  await page.keyboard.press("Escape");
  await one(".dm-panel").waitFor({ state: "detached" });
  assert.ok(await icon.evaluate((el) => el === document.activeElement));
  await icon.click();
  await one(".dm-panel .dm-row").waitFor();
  await shot("panel");
  await page.mouse.click(18, 90);
  await one(".dm-panel").waitFor({ state: "detached" });
  for (let i = 0; i < 3; i++) {
    await icon.click();
    await one('.dm-panel a[href$="' + threads[i] + '"]').click();
    await page.locator(".dm-dock textarea").nth(Math.min(i, 1)).waitFor();
    if (i === 0) await shot("dock");
  }
  await one(".dm-tabs button").waitFor();
  assert.equal(await page.locator(".dm-dock .dm-thread").count(), 2);
  await one(".dm-dock .dm-thread .dm-bar a").click();
  await page.waitForURL("**/u/*");
  await one(".dm-tabs button").waitFor();
  await page
    .getByRole("link", { name: "Message", exact: true })
    .first()
    .waitFor();
  await page.goto(origin + "/unreleased/messages/new");
  await page.getByLabel("Find a contact").fill(names[0]);
  await page.getByRole("button", { name: names[0], exact: true }).click();
  await page.waitForURL("**/messages/" + threads[0]);
  await page.reload();
  await one(".dm-thread textarea").waitFor();
  await page.goto(origin + "/unreleased/messages/" + threads[3]);
  await page.getByRole("button", { name: "Accept", exact: true }).waitFor();
  assert.equal(await page.locator(".dm-thread textarea").count(), 0);
  await page.goto(origin + "/unreleased/messages/" + threads[0]);
  const editor = one(".dm-thread textarea");
  await editor.waitFor();
  await shot("full");
  await editor.fill("Bring the street map");
  await editor.dispatchEvent("keydown", {
    key: "Enter",
    isComposing: true,
    bubbles: true,
  });
  assert.equal(await editor.inputValue(), "Bring the street map");
  await editor.press("Shift+Enter");
  assert.ok((await editor.inputValue()).endsWith("\n"));
  let lost = false;
  await page.route("**/api/communication", async (route) => {
    if (!lost && route.request().postDataJSON().op === "send") {
      lost = true;
      await route.fetch();
      return route.abort();
    }
    return route.continue();
  });
  await editor.press("Enter");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await page.getByText("Sent", { exact: true }).first().waitFor();
  assert.equal(
    (await post(me, { op: "thread", thread: threads[0] })).items.length,
    3
  );
  for (const [width, height, name] of [
    [768, 920, "tablet"],
    [640, 420, "zoom"],
    [360, 780, "mobile"],
  ]) {
    await page.setViewportSize({ width, height });
    await editor.waitFor();
    await shot(name);
    assert.ok((await editor.boundingBox()).y < height);
  }
  await one('[aria-label="Back to inbox"]').click();
  await one(".dm-list .dm-row").waitFor();
  await shot("mobile-list");
  await page.setViewportSize({ width: 1280, height: 840 });
  const incoming = (text) =>
    post(people[0], { op: "send", peer, text, retry: randomUUID() });
  for (let i = 1; i <= 32; i++) await incoming("Walk update " + i);
  await page.goto(origin + "/unreleased/messages/" + threads[0]);
  await one(".dm-history article").waitFor();
  const scroll = one(".dm-history .dm-scroll");
  await scroll.evaluate((el) => {
    el.scrollTop = 0;
  });
  await page
    .locator(".dm-history article")
    .nth(34)
    .waitFor({ state: "attached" });
  const offset = await scroll.evaluate((el) => el.scrollTop);
  assert.ok(offset > 0);
  await incoming("Last update");
  await page.evaluate(() => window.dispatchEvent(new Event("janark-refresh")));
  const jump = page.getByRole("button", { name: /New messages/ });
  await jump.waitFor();
  assert.ok(
    Math.abs((await scroll.evaluate((el) => el.scrollTop)) - offset) < 3
  );
  await jump.click();
  await editor.fill("Draft survives a temporary outage");
  await me.setOffline(true);
  await one('.dm-thread button:has-text("Offline")').waitFor();
  await me.setOffline(false);
  await one('.dm-thread button:has-text("Offline")').waitFor({
    state: "detached",
  });
  assert.equal(await editor.inputValue(), "Draft survives a temporary outage");
  await one('.dm-thread [aria-label="Conversation options"]').click();
  await page.getByRole("button", { name: "Report", exact: true }).click();
  await one(".dm-thread details[open] select").selectOption("spam");
  await page
    .getByRole("button", { name: "Share only this message with reviewers" })
    .click();
  await page.getByText("Reported", { exact: true }).waitFor();
  await one('.dm-thread [aria-label="Conversation options"]').click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Block", exact: true }).click();
  await page.waitForURL("**/unreleased/messages");
  await post(
    people[0],
    { op: "send", peer, text: "Blocked", retry: randomUUID() },
    403
  );
  await post(people[0], { op: "thread", thread: threads[0] }, 404);
  await page.goto(origin + "/unreleased/messages/" + threads[0]);
  await one('.dm-thread button:has-text("Retry")').waitFor();
  assert.equal(await page.locator(".dm-thread textarea").count(), 0);
  await page.goto(origin + "/unreleased");
  await icon.click();
  await one(".dm-panel .dm-row").click();
  await one(".dm-dock textarea").waitFor();
  await one('[aria-label="Account menu"]').click();
  await one("header details[open] button").click();
  await one(".dm-dock").waitFor({ state: "detached" });
  await icon.waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
});
