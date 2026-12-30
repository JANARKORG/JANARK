import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import manifest from "../config/policy/features.v1.json";
import { capabilities, resolveCapabilities } from "../apps/web/src/lib/capabilities";

test("policy rejects incomplete or unknown settings and only narrows access", () => {
  const dev = manifest.development;
  for (const invalid of [null, {}, { ...dev, auth: "true" }, { ...dev, extra: true }]) {
    assert.ok(Object.values(resolveCapabilities(invalid)).every(value => !value));
  }
  const paused = resolveCapabilities(dev, "publicWrites");
  assert.equal(paused.reports, false);
  assert.equal(paused.flags, true);
  assert.equal(paused.auth, true);
  assert.equal(resolveCapabilities(dev, "media").uploads, false);
  assert.equal(resolveCapabilities(dev, "media").mediaDelivery, false);
  assert.equal(resolveCapabilities(dev, "reports").reportChanges, false);
  assert.equal(resolveCapabilities(dev, "typo").reports, false);
});

test("paused handlers deny before parsing bodies or touching providers", async () => {
  process.env.NODE_ENV = "production";
  process.env.DATABASE_URL = "file::memory:";
  process.env.MONGODB_URI = "mongodb://127.0.0.1:1/disabled";
  process.env.JANARK_DISABLE_FEATURES = "";
  assert.ok(Object.values(capabilities().features).every(v => !v));
  const root = resolve("apps/web/src/app/api");
  let guarded = 0;
  const participation = new Set<string>();
  let attachments = 0;
  const files = readdirSync(root, { recursive: true, encoding: "utf8" });
  for (const file of files.filter(f => f.endsWith("/route.ts"))) {
    const route = await import(resolve(root, file));
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      if (!route[method] || file === "auth/logout/route.ts") continue;
      const response = await route[method](new Request("https://example.test", { method, body: "invalid" }),
        { params: Promise.resolve({ id: "fixture" }) });
      assert.equal(response.status, 503, method + " " + file);
      assert.equal((await response.json()).code, "FEATURE_DISABLED");
      if (/^(communities|events)\//.test(file)) participation.add(method+" "+file);
      else guarded++;
    }
  }
  assert.equal(guarded, 39);
  assert.deepEqual(participation,new Set(["events","communities"].flatMap(name=>
    ["POST","PUT","DELETE"].map(method=>method+" "+name+"/[[...path]]/route.ts"))));
  const { GET } = await import("../apps/web/src/app/api/capabilities/route");
  assert.deepEqual(await GET().json(), capabilities());
  const delivery = await import("../apps/web/src/app/api/uploads/[filename]/route");
  assert.equal((await delivery.GET(new Request("https://example.test"), {
    params: Promise.resolve({ filename: "aaaaaaaaaaaaaaaa.jpg" }),
  })).status, 404);

  process.env.NODE_ENV = "development";
  process.env.JANARK_DISABLE_FEATURES = "media";
  for (const name of ["reports", "comments", "comments/[id]", "demands", "issues", "notices",
    "proposals", "shares", "discussions", "feed", "memes"]) {
    const route = await import(resolve(root, name, "route.ts"));
    const method = name === "comments/[id]" ? "PATCH" : "POST";
    for (const key of ["mediaUrl", "imageUrl"]) {
      const result = await route[method](new Request("https://example.test", {
        method, body: JSON.stringify({ [key]: "https://example.test/test.jpg" }),
      }), { params: Promise.resolve({ id: "fixture" }) });
      assert.equal(result.status, 503, name);
      assert.equal((await result.json()).capability, "media", name);
      attachments++;
    }
  }
  assert.equal(attachments, 22);
});
