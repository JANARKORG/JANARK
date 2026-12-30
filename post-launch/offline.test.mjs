// Run only on the disposable launcher with JANARK_TEST_MONGO_OFFLINE=1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "playwright";

const origin = "http://localhost:" + Number(process.env.PARTICIPATION_PORT || 3317);

test("offline reads tell the truth and guest writes require authentication", async t => {
  assert.equal(process.env.JANARK_TEST_MONGO_OFFLINE, "1");
  const client = await request.newContext({baseURL:origin, extraHTTPHeaders:{Origin:origin}, maxRedirects:0});
  t.after(() => client.dispose());
  const feed = await client.get("/api/feed?limit=40");
  assert.equal(feed.status(), 200);
  const view = await feed.json();
  assert.equal(view.degraded, true);
  assert.equal(view.source, "sqlite");
  for (const path of ["discussions", "dashboard", "dashboard?statsOnly=1"]) {
    const result = await client.get("/api/" + path);
    assert.equal(result.status(), 503);
    assert.match(result.headers()["cache-control"], /no-store/);
    assert.equal((await result.json()).code, "SERVICE_UNAVAILABLE");
  }
  const data = {title:"Fixture", body:"Offline", acceptedTerms:true, termsVersion:"2026-07-21.3"};
  for (const path of ["feed", "discussions"]) {
    assert.equal((await client.post("/api/"+path, {data})).status(), 401);
  }
  assert.equal((await client.patch("/api/feed", {data:{id:"fixture"}})).status(), 401);
});
