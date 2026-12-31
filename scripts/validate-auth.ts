import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { applyFixtureMigrations } from "./fixture-migrations";

test("one OTP claimant, session rollback, lockout, expiry and overlapping delivery", async () => {
  const dir = mkdtempSync(join(tmpdir(), "janark-auth-"));
  const file = join(dir, "fixture.db");
  process.env.DATABASE_URL = "file:" + file;
  process.env.PHONE_HASH_SALT = "synthetic-test-only-salt-for-session";
  const sql = new DatabaseSync(file);
  try { applyFixtureMigrations(sql); } finally { sql.close(); }
  const { prisma: db } = await import("../apps/web/src/lib/db");
  try {
    const { assertRateLimit } = await import("../apps/web/src/lib/anti-bot");
    const reserve = () => assertRateLimit("fixture-budget", 3, 60000);
    for (const pass of [1, 2]) {
      const attempts = await Promise.all(Array.from({ length: 12 }, reserve));
      assert.equal(attempts.filter(r => r.ok).length, 3);
      assert.equal(attempts.filter(r => !r.ok && r.status === 429).length, 9);
      assert.equal((await db.rateLimitBucket.findFirstOrThrow()).count, 3);
      if (pass === 1) await db.rateLimitBucket.updateMany({ data: { windowStart: new Date(0) } });
    }
    assert.equal((await assertRateLimit("disabled", 0, 60000)).ok, false);
    const { issueOtp, verifyOtp } = await import("../apps/web/src/lib/otp");
    const { hashPhone } = await import("../apps/web/src/lib/phone");
    const { SESSION_COOKIE, resolveSessionFromRequest } = await import("../apps/web/src/lib/session");
    const phone = "910000000000";
    const hash = hashPhone(phone);
    const send = (code: string) => issueOtp(db, hash, code, async () => ({ ok: true }));
    const verify = (code: string) => verifyOtp(db, phone, code);
    const resolve = (token: string) => resolveSessionFromRequest(new Request("https://example.test", {
      headers: { cookie: SESSION_COOKIE + "=" + token },
    }));
    assert.equal(await send("123456"), true);
    const results = await Promise.all([verify("123456"), verify("123456")]);
    assert.equal(results.filter(Boolean).length, 1);
    const first = results.find(Boolean)!;
    assert.equal(await db.authSession.count(), 1);
    assert.equal(await verify("123456"), null);
    assert.equal(await db.phoneIdentity.count(), 1);
    assert.notEqual((await db.authSession.findFirstOrThrow()).tokenHash, first.token);

    // A new identity has a public avatar before any preferences are saved.
    const { avatars, avatarFor } = await import("../apps/web/src/lib/avatars");
    const { withAvatars } = await import("../apps/web/src/lib/public-avatars");
    const originalEnv = process.env.NODE_ENV;
    Object.assign(process.env, { NODE_ENV: "development" });
    const { PATCH } = await import("../apps/web/src/app/api/preferences/route");
    const anonId = first.identity.anonId;
    const initial = avatarFor(anonId);
    assert.deepEqual(await withAvatars([{ anonId }]), [{ anonId, avatarId: initial }]);
    const avatarId = avatars.find(id => id !== initial)!;
    const patch = (body: object, token = first.token) => PATCH(new Request("https://example.test/api/preferences", {
      method: "PATCH", headers: { cookie: SESSION_COOKIE + "=" + token }, body: JSON.stringify(body),
    }));
    assert.equal((await patch({ avatarId, anonId }, "")).status, 401);
    assert.equal((await patch({ avatarId, anonId: "jn-xxxxxxxx" })).status, 403);
    assert.equal((await patch({ avatarId: "../invalid", anonId })).status, 400);
    assert.equal((await patch({ anonId, highlight: "unlisted" })).status, 400);
    assert.equal((await patch({ anonId: "jn-xxxxxxxx", highlight: "Education" })).status, 403);
    assert.equal((await patch({ anonId, highlight: "Education" })).status, 200);
    assert.equal((await (await patch({ avatarId, anonId })).json()).settings.highlight, "Education");
    assert.equal((await (await patch({ anonId, highlight: "" })).json()).settings.highlight, undefined);
    assert.equal((await patch({ preferences: { showOnlineHint: false } })).status, 200);
    assert.deepEqual(await withAvatars([{ anonId }]), [{ anonId, avatarId }]);

    if (originalEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Object.assign(process.env, { NODE_ENV: originalEnv });

    await send("234567");
    await db.$executeRawUnsafe("CREATE TRIGGER reject_login BEFORE INSERT ON AuthSession BEGIN SELECT RAISE(ABORT,'fixture'); END");
    await assert.rejects(verify("234567"));
    assert.equal(await db.authSession.count({ where: { revokedAt: null } }), 1);
    assert.equal(await db.phoneOtp.count({ where: { consumed: false } }), 1);
    await db.$executeRawUnsafe("DROP TRIGGER reject_login");
    const second = await verify("234567");
    assert.equal(second?.identity.anonId, first.identity.anonId);
    assert.equal(await resolve(first.token), null);
    assert.equal((await resolve(second!.token))?.phoneHash, hash);

    await send("345678");
    for (let i = 0; i < 5; i++) assert.equal(await verify("000000"), null);
    assert.equal(await verify("345678"), null);
    assert.equal(await db.phoneOtp.count({ where: { failedAttempts: 5, consumed: true } }), 1);
    await send("456789");
    await db.phoneOtp.updateMany({ data: { expiresAt: new Date(0) } });
    assert.equal(await verify("456789"), null);
    assert.equal(await issueOtp(db, hash, "567890", async () => { throw new Error("offline"); }), false);
    assert.equal(await verify("567890"), null);

    const stale = await issueOtp(db, hash, "678901", async () => {
      assert.equal(await verify("678901"), null);
      assert.equal(await send("789012"), true);
      return { ok: true };
    });
    assert.equal(stale, false);
    assert.equal(await verify("678901"), null);
    assert.ok(await verify("789012"));
    assert.equal(await db.authSession.count({ where: { revokedAt: null } }), 1);
    assert.equal(await db.visitorPhoneLink.count(), 0);
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("logout requires confirmed revocation and warns on lost responses", async () => {
  const { clearPhoneSession } = await import("../apps/web/src/lib/client-id");
  const original = globalThis.fetch;
  const target = new EventTarget();
  let warnings = 0;
  Object.assign(globalThis, { window: Object.assign(target, { alert: () => warnings++ }) });
  try {
    globalThis.fetch = async () => Response.json({ ok: false }, { status: 503 });
    assert.equal(await clearPhoneSession(), false);
    globalThis.fetch = async () => { throw new Error("offline"); };
    assert.equal(await clearPhoneSession(), false);
    globalThis.fetch = async () => Response.json({ ok: true });
    assert.equal(await clearPhoneSession(), true);
    assert.equal(warnings, 2);
  } finally {
    globalThis.fetch = original;
    Reflect.deleteProperty(globalThis, "window");
  }
});
