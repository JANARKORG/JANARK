import assert from "node:assert/strict";
import { test } from "node:test";
import { chmodSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { assertMongoConfig, assertPrivateSqlite } from "../apps/web/src/lib/production-stores";
import { commentFailure } from "../apps/web/src/lib/http";

test("SQLite requires owner-only database, directory and sidecars", t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "janark-private-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "fixture.db");
  writeFileSync(file, "fixture", {mode:0o600});
  const check = () => assertPrivateSqlite("file:" + file);
  check();
  for (const raw of [undefined, "file:dev.db", "file::memory:", "file:" + file + "?mode=ro"]) {
    assert.throws(() => assertPrivateSqlite(raw));
  }
  chmodSync(dir, 0o755);
  assert.throws(check);
  chmodSync(dir, 0o700);
  chmodSync(file, 0o644);
  assert.throws(check);
  chmodSync(file, 0o600);
  symlinkSync(file, file + "-wal");
  assert.throws(check);
});

test("production Mongo connections require database-specific authentication and verified TLS", () => {
  const original = process.env;
  try {
    process.env = {};
    const uri = "mongodb://janark_app:fixture@mongo:27017/janark?tls=true";
    assertMongoConfig(uri);
    for (const invalid of [
      uri.replace("tls=true", "tls=false"), uri.replace("janark_app:fixture@", ""),
      uri.replace("janark_app", "root"), uri + "&authSource=admin",
      uri + "&tlsAllowInvalidCertificates=true", uri + "&tlsAllowInvalidHostnames=true",
      uri + "&tlsInsecure=true",
    ]) assert.throws(() => assertMongoConfig(invalid), /verified TLS/);
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    assert.throws(() => assertMongoConfig(uri));
  } finally { process.env = original; }
});

test("comment errors expose only known feedback", async () => {
  const failure = commentFailure(new Error("fixture-private-driver-message"));
  assert.equal(failure.status, 503);
  assert.doesNotMatch(await failure.text(), /fixture-private/);
  assert.match(failure.headers.get("cache-control") ?? "", /no-store/);
  for (const [message, status] of [["Not found",404],["Forbidden",403],["Invalid reply parent",400]] as const) {
    assert.equal(commentFailure(new Error(message)).status, status);
  }
});
