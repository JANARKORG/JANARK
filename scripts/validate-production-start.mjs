// Run after the production build. Never inherit deployment credentials.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { mkdtempSync, realpathSync, rmSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { createRequire } from "node:module";

const cwd = resolve("apps/web");
const next = createRequire(resolve(cwd, "package.json")).resolve("next/dist/bin/next");
const listener = createServer();
listener.listen(0, "127.0.0.1");
await once(listener, "listening");
const { port } = listener.address();
await new Promise(done => listener.close(done));
const dir = realpathSync(mkdtempSync(resolve(tmpdir(), "janark-start-")));
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
const file = resolve(dir, "fixture.db");
const db = new DatabaseSync(file);
db.exec("CREATE TABLE Fixture(id INTEGER)");
db.close();
chmodSync(file, 0o600);
const env = {
  PATH: process.env.PATH, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
  DATABASE_URL: "file:" + file, MONGODB_URI: "mongodb://fixture:fixture@127.0.0.1:1/fixture?tls=true",
  NEXT_PUBLIC_SITE_URL: "https://example.test", MSG91_AUTH_KEY: "fixture",
  MSG91_TEMPLATE_ID: "fixture", JANARK_PROJECTION_WORKER: "0",
  PHONE_HASH_SALT: "", IP_HASH_SALT: "", HUMAN_TOKEN_SECRET: "",
};
for (const valid of [false, true]) {
  if (valid) {
    for (const key of ["PHONE_HASH_SALT", "IP_HASH_SALT", "HUMAN_TOKEN_SECRET"]) {
      env[key] = randomBytes(32).toString("hex");
    }
  }
  const child = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", String(port)],
    { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  let logs = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", chunk => { logs += chunk; });
  const stopped = once(child, "close");
  try {
    if (!valid) {
      const timeout = delay(15000, null, { ref: false });
      assert.deepEqual(await Promise.race([stopped, timeout]), [1, null]);
      assert.match(logs, /Production security configuration rejected/);
      console.log("Missing secrets stopped the production process.");
      continue;
    }
    let response;
    for (let i = 0; i < 80 && child.exitCode === null; i++) {
      response = await fetch("http://127.0.0.1:" + port + "/api/capabilities", {
        headers: { "X-Forwarded-Proto": "https" }, redirect: "manual", signal: AbortSignal.timeout(3000),
      }).catch(() => null);
      if (response) break;
      await delay(150);
    }
    assert.equal(response?.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    for (const key of ["strict-transport-security","content-security-policy","x-content-type-options","x-frame-options"]) {
      assert.ok(response.headers.get(key), key);
    }
    const { features } = await response.json();
    assert.equal(Object.keys(features).length, 19);
    assert.ok(Object.values(features).every(value => value === false));
    console.log("Configured server returned security headers and all 19 release gates closed.");
  } finally {
    if (child.exitCode === null) child.kill("SIGTERM");
    await stopped;
  }
}
