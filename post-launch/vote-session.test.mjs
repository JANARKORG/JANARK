// Disposable local preview only. Two verified accounts share one browser cookie jar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";

test("a signed ballot cannot follow a user across account switch or logout", async t => {
  const origin = "http://localhost:" + Number(process.env.PARTICIPATION_PORT || 3317);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext();
  const post = async (route, data) => {
    const res = await context.request.post(origin + "/api/" + route, {
      headers: { Origin: origin }, data, maxRedirects: 0,
    });
    assert.ok(res.ok(), route + " " + res.status());
    return res.json();
  };
  const other = await context.newPage();
  await other.goto(origin + "/logo/JanarkNLogoWhite.svg");
  async function login(phone) {
    const {devCode} = await post("auth/phone/request", {phone});
    assert.ok(devCode, "Expected local verification");
    const {session} = await post("auth/phone/verify", {phone,code:devCode});
    await other.evaluate(s => localStorage.setItem("janark_phone_session", JSON.stringify(s)), session);
    return session.anonId;
  }
  async function logout() {
    await post("auth/logout",{});
    await other.evaluate(() => localStorage.removeItem("janark_phone_session"));
  }
  const a = await login("0000000035");
  const created = await post("proposals", {
    title:"Local test ballot " + randomUUID().slice(0,8),
    description:"Should the sample shelter be moved?", voteType:"preference",
    options:["Yes","No","Abstain"], acceptedTerms:true, termsVersion:"2026-07-21.3",
  });
  const id = created.proposal?.id || created.id;
  assert.ok(id);
  const payload = {choice:"Yes", requestId:randomUUID(), definitionId:created.proposal.ballot.definitionId};
  assert.equal((await post("votes/"+id,payload)).replayed,false);
  assert.equal((await post("votes/"+id,payload)).replayed,true);
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on("pageerror", e=>errors.push(e.message));
  await page.goto(origin + "/unreleased/vote/" + id);
  const main = page.locator("main").first();
  const saved = main.getByText("Your vote is saved.",{exact:true});
  await saved.waitFor();
  const verifyClear = async () => {
    await main.getByText("Submit vote",{exact:true}).waitFor();
    assert.equal(await saved.count(),0);
    assert.equal(await main.locator("input:checked").count(),0);
    assert.doesNotMatch(await main.innerText(), /You selected:/);
  };
  await logout();
  await verifyClear();
  const b = await login("0000000036");
  assert.notEqual(a,b);
  await page.locator('header a[href$="/u/'+b+'"]').first().waitFor({state:"attached"});
  await verifyClear();
  const mine = await context.request.get(origin + "/api/votes/me?proposalId=" + encodeURIComponent(id));
  assert.equal(mine.status(),200);
  assert.equal((await mine.json()).vote,null);
  await page.reload();
  await verifyClear();
  assert.deepEqual(errors,[]);
});
