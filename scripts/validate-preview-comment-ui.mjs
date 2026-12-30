// Run against npm run dev:preview. No requests that change data reach the server.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = "http://localhost:3000";
const author = "jn-aaaaaaaa";
const avatarId = "cs10600435067026865684";

test("comment drafts, saved avatars, reply failure and identity changes", { timeout: 30000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      serviceWorkers: "block",
      viewport: { width: 320, height: 820 },
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    let viewer = null;
    const writes = [];
    const refresh = () => page.evaluate(() => window.dispatchEvent(new Event("janark:refresh-session")));
    await page.route("**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (request.method() !== "GET") {
        if (url.pathname === "/api/comments" && request.method() === "POST") {
          writes.push(request.postDataJSON());
          return route.fulfill({ status: 503, json: { error: "Reply temporarily unavailable" } });
        }
        return route.abort();
      }
      if (url.pathname === "/api/auth/me") {
        return route.fulfill(viewer ? { json: { session: {
          anonId: viewer, anonymous: true, authenticated: true, hint: "fixture",
        } } } : { status: 401, json: {} });
      }
      if (url.pathname === "/api/preferences") {
        return route.fulfill({ json: { settings: { preferences: {}, avatarId } } });
      }
      if (url.pathname === "/api/comments") {
        return route.fulfill({ json: { comments: [{
          id: "parent", authorAnonId: author, authorLabel: author,
          createdAt: "2026-12-20T00:00:00Z", body: "Is there an accessible entrance?",
          isMine: viewer === author, upvotes: 1, downvotes: 0, score: 1, replies: [],
        }] } });
      }
      return route.continue();
    });
    await page.goto(origin + "/unreleased/vote/pilot-shade-at-bus-stops");
    const thread = page.locator('section[aria-label="Comments"]');
    const comment = thread.locator("li").first();
    const draft = thread.getByLabel("Add a comment", { exact: true });
    await comment.waitFor();
    await draft.fill("Draft before sign-in");
    viewer = author;
    await refresh();
    await thread.getByText("Posting as", { exact: false }).waitFor();
    await comment.locator('img[src="/cartoonset/' + avatarId + '.png"]').waitFor();
    assert.equal(await draft.inputValue(), "Draft before sign-in");
    await comment.locator("summary").click();
    await comment.getByText("Edit", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await comment.getByRole("button", { name: "Reply", exact: true }).click();
    const reply = comment.locator("form");
    const send = reply.getByRole("button", { name: "Post reply" });
    await reply.locator("textarea").fill("My unfinished reply");
    assert.ok(await send.isDisabled());
    await reply.getByRole("checkbox").check();
    await send.click();
    await comment.getByRole("alert").waitFor();
    assert.equal(writes.length, 1);
    assert.equal(writes[0].parentId, "parent");
    assert.ok(writes[0].acceptedTerms && writes[0].termsVersion);
    assert.equal(await reply.locator("textarea").inputValue(), "My unfinished reply");
    assert.ok(await thread.evaluate(node => node.scrollWidth <= node.clientWidth));
    viewer = "jn-bbbbbbbb";
    await refresh();
    await thread.getByText(viewer, { exact: true }).waitFor();
    await comment.waitFor();
    assert.equal(await draft.inputValue(), "");
    assert.equal(await comment.locator("form").count(), 0);
    assert.equal(await thread.getByRole("alert").count(), 0);
    await comment.locator("summary").click();
    assert.equal(await comment.getByText("Edit", { exact: true }).count(), 0);
    assert.equal(await comment.getByText("Delete", { exact: true }).count(), 0);
    await comment.getByRole("button", { name: "Report this comment" }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
