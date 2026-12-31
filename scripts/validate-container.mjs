// Test a locally built image. No host ports, application volumes or deployment secrets.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

const image = process.argv[2];
assert.ok(image, "Supply a local Janark image tag built for https://example.test");
const dir = mkdtempSync(join(tmpdir(), "janark-container-"));
const file = join(dir, "check.db");
const docker = (...args) => execFileSync("docker", args, {
  encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"],
}).trim();
let id;
try {
  writeFileSync(file, "");
  execFileSync(resolve("node_modules/.bin/prisma"), ["migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: "file:" + file }, stdio: "pipe",
  });
  const db = new DatabaseSync(file);
  db.exec(`INSERT INTO CitizenReport (id,type,title,body,locationLevel,updatedAt)
    VALUES ('restart-check','issue','Fixture','Test only','town',CURRENT_TIMESTAMP)`);
  db.close();
  const env = {
    NEXT_PUBLIC_SITE_URL: "https://example.test", HOSTNAME: "127.0.0.1",
    MONGODB_URI: "mongodb://fixture:fixture@127.0.0.1:1/fixture?tls=true", MSG91_AUTH_KEY: "fixture",
    MSG91_TEMPLATE_ID: "fixture", JANARK_PROJECTION_WORKER: "0",
  };
  for (const key of ["PHONE_HASH_SALT","IP_HASH_SALT","HUMAN_TOKEN_SECRET"]) {
    env[key] = randomBytes(32).toString("hex");
  }
  id = docker("create", "--pull=never", "--network=none",
    ...Object.entries(env).flatMap(([key, value]) => ["-e", key + "=" + value]), image);
  docker("cp", file, id + ":/data/janark.db");
  for (const pass of [1, 2]) {
    docker("start", id);
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      await sleep(500);
      if (docker("inspect", "-f", "{{.State.Running}}", id) !== "true") break;
      try {
        const body = docker("exec", "--user", "nextjs", id, "node", "-e",
          `fetch('http://127.0.0.1:3000/api/capabilities',{headers:{'X-Forwarded-Proto':'https'},redirect:'error'})
            .then(async r=>{if(!r.ok)process.exit(1);console.log(await r.text())})`);
        const { features } = JSON.parse(body);
        ready = Object.keys(features).length === 19 && Object.values(features).every(v => v === false);
        if (ready) break;
      } catch { /* Listener still starting. */ }
    }
    if (!ready) execFileSync("docker", ["logs", "--tail", "12", id], { stdio: "inherit" });
    assert.ok(ready, "Container failed readiness check");
    docker("stop", "--time", "8", id);
    const copy = join(dir, "pass-" + pass + ".db");
    docker("cp", id + ":/data/janark.db", copy);
    const result = new DatabaseSync(copy, { readOnly: true });
    assert.equal(result.prepare("SELECT body FROM CitizenReport WHERE id='restart-check'").get()?.body, "Test only");
    assert.equal(result.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    result.close();
    console.log("Container start", pass, "passed with retained report and 19 closed gates.");
  }
  // Change only the disposable database, then confirm an unexpected schema prevents startup.
  const drift = new DatabaseSync(file);
  drift.exec("CREATE TABLE UnexpectedFixtureColumnSet (id TEXT PRIMARY KEY)");
  drift.close();
  docker("cp", file, id + ":/data/janark.db");
  docker("start", id);
  assert.equal(docker("wait", id), "1");
  const logs = spawnSync("docker", ["logs", id], { encoding: "utf8" });
  assert.match(logs.stderr, /schema check failed|database preflight failed/);
  console.log("Container rejected the deliberately drifted test database.");
} finally {
  if (id) docker("rm", "-f", "-v", id);
  rmSync(dir, {recursive:true,force:true});
}
