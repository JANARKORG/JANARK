import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { applyFixtureMigrations } from "./fixture-migrations";

test("private intake, reviewer access, thread holds and attachment delivery", async () => {
  const dir = mkdtempSync(join(tmpdir(), "janark-flags-"));
  const file = join(dir, "fixture.db");
  process.env.DATABASE_URL = "file:" + file;
  process.env.PHONE_HASH_SALT = "synthetic-test-only-salt-for-session";
  Object.assign(process.env, {
    STORAGE_PROVIDER: "local", UPLOAD_DIR: dir,
    NODE_ENV: "development", JANARK_DISABLE_FEATURES: "publicWrites,telemetry",
    NEXT_PUBLIC_SITE_URL: "http://localhost:3000", JANARK_REVIEWER_IDS: "",
    MONGODB_URI: "mongodb://127.0.0.1:1/disabled",
  });
  const sql = new DatabaseSync(file);
  try { applyFixtureMigrations(sql); } finally { sql.close(); }
  const { prisma: db } = await import("../apps/web/src/lib/db");
  try {
    const { SESSION_COOKIE, replaceSession } = await import("../apps/web/src/lib/session");
    const { POST } = await import("../apps/web/src/app/api/flags/route");
    const { GET, PATCH } = await import("../apps/web/src/app/api/moderation/flags/route");
    const origin = "http://localhost:3000";
    async function login(id: string) {
      const phoneHash = id.repeat(64);
      await db.phoneIdentity.create({ data: { id, phoneHash, phoneHint: "01", anonId: "jn-" + id.repeat(8) } });
      const token = await db.$transaction((tx) => replaceSession(tx, phoneHash));
      return SESSION_COOKIE + "=" + token;
    }
    const user = await login("a");
    const staff = await login("b");
    const { POST: upload } = await import("../apps/web/src/app/api/upload/route");
    const sharp = (await import("sharp")).default;
    const image = await sharp({ create: { width: 4, height: 4, channels: 3, background: "blue" } })
      .jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const send = (data: Buffer) => {
      const body = new FormData();
      body.set("file", new Blob([new Uint8Array(data)], { type: "image/jpeg" }), "fixture.jpg");
      return upload(new Request(origin + "/api/upload", { method: "POST", headers: { origin, cookie: user }, body }));
    };
    process.env.JANARK_DISABLE_FEATURES = "telemetry";
    const stored = await send(image);
    assert.equal(stored.status, 200);
    const name = (await stored.json()).url.split("/").pop();
    assert.ok((await sharp(image).metadata()).exif);
    assert.equal((await sharp(join(dir, name)).metadata()).exif, undefined);
    assert.equal((await send(image.subarray(0, 32))).status, 400);
    assert.equal((await send(Buffer.alloc(9 * 1024 * 1024))).status, 413);
    const { createLocalStorageProvider } = await import("../apps/web/src/lib/object-storage/local");
    await assert.rejects(createLocalStorageProvider().putObject({
      key: name, body: image, contentType: "image/jpeg",
    }), { code: "EEXIST" });
    process.env.JANARK_DISABLE_FEATURES = "publicWrites,telemetry";
    const review = (cookie = "", query = "") => GET(new Request(origin + "/api/moderation/flags" + query,
      { headers: { cookie, "x-reviewer-id": "b" } }));
    const post = (targetId = "r1", detail = "sensitive") => POST(new Request(origin + "/api/flags", {
      method: "POST", headers: { origin, cookie: user, "Content-Type": "application/json" },
      body: JSON.stringify({ targetType: "report", targetId, reason: "doxxing", voterKey: "forged", detail }),
    }));
    assert.equal((await review()).status, 401);
    assert.equal((await review(staff)).status, 403);
    process.env.JANARK_REVIEWER_IDS = "b";
    assert.equal((await review(user, "?id=r1")).status, 403);
    assert.equal((await post("r1", "x".repeat(501))).status, 400);
    const replies = await Promise.all([post(), post()]);
    assert.deepEqual(replies.map((r) => r.status).sort(), [200, 201]);
    const [first, second] = await Promise.all(replies.map((r) => r.json()));
    assert.deepEqual(first.receipt, second.receipt);
    assert.deepEqual(Object.keys(first.receipt).sort(), ["createdAt", "id"]);
    assert.equal((await (await post("r1", "changed")).json()).alreadyReported, true);
    assert.equal(await db.contentFlag.count(), 1);
    assert.equal((await db.contentFlag.findFirstOrThrow()).reporterKey, "a".repeat(64));
    const response = await review(staff);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const { items } = await response.json();
    assert.deepEqual(Object.keys(items[0]).sort(), ["assignedToMe","createdAt","id","priority","reason","revision","state","targetId","targetType","triageDueAt"]);
    assert.equal(Date.parse(items[0].triageDueAt) - Date.parse(items[0].createdAt), 900000);
    const query = "?id=" + first.receipt.id;
    const { item } = await (await review(staff, query)).json();
    assert.equal(item.detail, "sensitive");
    assert.equal("reporterKey" in item, false);
    const id = first.receipt.id;
    assert.equal(await db.reviewAccess.count({ where: { flagId: id, reviewerId: "b" } }), 1);
    const backup = await login("c");
    process.env.JANARK_REVIEWER_IDS = "b,c";
    const act = (cookie: string, revision: number, action: string, reason = "fixture", site = origin, flagId = id) =>
      PATCH(new Request(origin + "/api/moderation/flags", {
        method: "PATCH", headers: { cookie, origin: site, "Content-Type": "application/json" },
        body: JSON.stringify({ id: flagId, revision, action, reason, reviewerId: "forged" }),
      }));
    assert.equal((await act(user, 0, "claim")).status, 403);
    assert.equal((await act(staff, 0, "claim", "", "https://other.test")).status, 403);
    assert.equal((await act(staff, 0, "dismiss")).status, 409);
    const race = await Promise.all([act(staff, 0, "claim"), act(backup, 0, "claim")]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    const [owner, other] = race[0].ok ? [staff, backup] : [backup, staff];
    assert.equal((await act(other, 1, "dismiss")).status, 403);
    assert.equal((await act(owner, 1, "dismiss", "")).status, 400);
    assert.equal((await act(owner, 1, "escalate")).status, 200);
    assert.equal((await act(other, 2, "claim")).status, 200);
    assert.equal((await act(other, 3, "dismiss")).status, 200);
    assert.equal((await act(owner, 4, "reopen")).status, 200);
    const history = (await (await review(staff, query)).json()).item.reviews;
    assert.deepEqual(history.map((e) => e.action), ["reopen","dismiss","claim","escalate","claim"]);
    assert.equal(history[0].reviewerId, owner === staff ? "b" : "c");
    await assert.rejects(db.reviewEvent.deleteMany());
    await assert.rejects(db.reviewEvent.updateMany({ data: { reason: "changed" } }));
    await assert.rejects(db.reviewAccess.deleteMany());
    assert.equal(await db.reviewEvent.count(), 5);
    await db.$executeRawUnsafe("CREATE TRIGGER reject_audit BEFORE INSERT ON ReviewAccess BEGIN SELECT RAISE(ABORT,'fixture'); END");
    assert.equal((await review(staff, query)).status, 503);
    await db.contentFlag.createMany({ data: Array.from({length: 26}, (_, i) => ({
      targetType: "report", targetId: String(i), reason: "spam", reporterKey: "fixture",
    })) });
    const page = await (await review(staff, "?priority=routine")).json();
    assert.equal(page.items.length, 25);
    const last = await (await review(staff, "?priority=routine&after=" + page.next)).json();
    assert.equal(last.items.length, 1);
    assert.equal(last.next, null);
    assert.equal(new Set([...page.items, ...last.items].map((r) => r.id)).size, 26);
    process.env.JANARK_REVIEWER_IDS = "";
    assert.equal((await review(staff, query)).status, 403);
    await db.$executeRawUnsafe("CREATE TRIGGER reject_flag BEFORE INSERT ON ContentFlag BEGIN SELECT RAISE(ABORT,'fixture'); END");
    assert.equal((await post("r2")).status, 503);
    assert.equal(await db.contentFlag.count(), 27);

    await db.$executeRawUnsafe("DROP TRIGGER reject_flag");
    process.env.JANARK_REVIEWER_IDS = "b,c";
    const { GET: comments } = await import("../apps/web/src/app/api/comments/route");
    const { assertTargetExists } = await import("../apps/web/src/lib/engage");
    const list = async () => (await (await comments(new Request(
      origin + "/api/comments?targetType=report&targetId=r1",
    ))).json()).comments;
    const { GET: download } = await import("../apps/web/src/app/api/uploads/[filename]/route");
    const key = "abcdef1234567890.gif";
    const unrelated = "1111111111111111.gif";
    const getFile = (filename = key) => download(new Request(origin + "/uploads/" + filename),
      { params: Promise.resolve({ filename }) });
    for (const name of [key, unrelated]) writeFileSync(join(dir, name), "fixture");
    assert.equal(await (await getFile()).text(), "fixture");
    const create = (id: string, parentId: string | null) => db.engagementComment.create({
      data: { id, parentId, targetType: "report", targetId: "r1", body: id, authorLabel: "test" },
    });
    await create("root", null);
    await create("reply", "root");
    await create("nested", "reply");
    await create("sibling", null);
    await db.engagementComment.update({ where: { id: "nested" }, data: {
      mediaUrl: origin + "/unreleased/uploads/%61" + key.slice(1) + "?size=2#preview",
    } });
    const decide = (targetId: string, revision: number, action: string) =>
      act(staff, revision, action, "fixture", origin, "case-" + targetId);
    for (const targetId of ["reply", "root"]) {
      await db.contentFlag.create({ data: {
        id: "case-" + targetId, targetType: "comment", targetId, reason: "spam", reporterKey: "fixture",
      } });
      assert.equal((await decide(targetId, 0, "claim")).status, 200);
      assert.equal((await decide(targetId, 1, "restrict")).status, 200);
    }
    assert.deepEqual((await list()).map((r: { id: string }) => r.id), ["sibling"]);
    assert.equal(await assertTargetExists("comment", "nested"), false);
    const { canDeliverUpload } = await import("../apps/web/src/lib/upload-visibility");
    assert.equal(await canDeliverUpload(key.toUpperCase()), false);
    const blocked = await getFile();
    assert.equal(blocked.status, 404);
    assert.equal(blocked.headers.get("cache-control"), "private, no-store");
    assert.equal(await (await getFile(unrelated)).text(), "fixture");
    await assert.rejects(create("late", "nested"));
    await assert.rejects(db.engagementComment.update({ where: { id: "reply" }, data: { body: "changed" } }));
    await assert.rejects(db.engagementComment.delete({ where: { id: "root" } }));
    assert.equal((await decide("root", 2, "restore")).status, 200);
    assert.equal((await list()).find((r: {id: string}) => r.id === "root").replies.length, 0);
    assert.equal(await db.commentHold.count(), 2);
    assert.equal((await getFile()).status, 404);
    assert.equal((await decide("reply", 2, "restore")).status, 200);
    const root = (await list()).find((r: {id: string}) => r.id === "root");
    assert.equal(root.replies[0].replies[0].body, "nested");
    assert.equal(await (await getFile()).text(), "fixture");
    assert.equal(await db.commentHold.count(), 0);
    await db.$executeRawUnsafe("CREATE TRIGGER reject_hold BEFORE INSERT ON CommentHold BEGIN SELECT RAISE(ABORT,'fixture'); END");
    assert.equal((await decide("root", 3, "reopen")).status, 200);
    assert.equal((await decide("root", 4, "claim")).status, 200);
    assert.equal((await decide("root", 5, "restrict")).status, 503);
    assert.equal(await db.reviewEvent.count({ where: { flagId: "case-root" } }), 5);
    await db.$executeRawUnsafe("DROP TRIGGER restrict_comment");
    const unavailable = await comments(new Request(origin + "/api/comments?targetType=report&targetId=r1"));
    assert.equal(unavailable.status, 503);
    assert.equal((await getFile()).status, 404);
    assert.equal((await decide("root", 5, "restrict")).status, 503);
    assert.equal(await db.commentHold.count(), 0);
    // Disposable fixture only. Simulate a pre-review development snapshot.
    for (const table of ["CommentHold", "ReviewAccess", "ReviewEvent"]) {
      await db.$executeRawUnsafe("DROP TABLE " + table);
    }
    assert.equal(await canDeliverUpload(key), true);
    process.env.NODE_ENV = "production";
    assert.equal(await canDeliverUpload(key), false);
    process.env.NODE_ENV = "development";
    await db.$executeRawUnsafe("CREATE TABLE _prisma_migrations (migration_name TEXT)");
    await db.$executeRawUnsafe("INSERT INTO _prisma_migrations VALUES ('20261229140000_comment_holds')");
    assert.equal(await canDeliverUpload(key), false);
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
