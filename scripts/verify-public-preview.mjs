import assert from "node:assert/strict";

const origin = "https://janark.org";
const read = async path => {
  const response = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, path);
  return response;
};
const landing = await (await read("/")).text();
assert.match(landing, /href="\/unreleased"/);
const preview = await (await read("/unreleased")).text();
assert.match(preview, /_next\/static/);
const redirect = await fetch("https://www.janark.org/unreleased", { redirect: "manual", signal: AbortSignal.timeout(15000) });
assert.equal(redirect.status, 301);
assert.equal(redirect.headers.get("location"), origin + "/unreleased");
const { features } = await (await read("/api/capabilities")).json();
assert.equal(Object.keys(features).length, 19);
assert.ok(Object.values(features).every(flag => flag === false));
const { posts } = await (await read("/api/feed?limit=5")).json();
assert.deepEqual(posts, []);
// Probe the read-only capabilities endpoint without sending any user data.
const blocked = await fetch(origin + "/api/capabilities", {
  method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
});
assert.equal(blocked.status, 405);
assert.equal(await blocked.text(), "This preview is read-only.");
console.log("Verified homepage link, preview, www redirect, 19 disabled flags, empty feed and edge write denial.");
const login = await (await read("/unreleased/login")).text();
assert.match(login, /Temporary profile/);
assert.match(login, /Indian mobile number/);
assert.match(login, /Generate Dev OTP/);
assert.doesNotMatch(login, /PHONE_HASH_SALT|Send OTP/);
assert.equal((await fetch(origin + "/api/auth/me")).status, 401);
console.log("Preview login uses browser-only Dev OTP and anonymous requests remain unauthenticated.");
