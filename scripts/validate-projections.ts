import { test } from "node:test";
import { strict as assert } from "node:assert";
import { applyFixtureMigrations } from "./fixture-migrations";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

test("durable receipts, rollback, Mongo failure, replay and deletion", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "janark-projections-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "isolated.db");
  process.env.DATABASE_URL = "file:" + file;
  process.env.NODE_ENV = "production";
  process.env.PHONE_HASH_SALT = "synthetic-fixture-only-test-secret";
  process.env.MONGODB_URI = "mongodb://127.0.0.1:1/disabled";
  const fixture = new DatabaseSync(file);
  try {
    applyFixtureMigrations(fixture);
  } finally { fixture.close(); }
  const { prisma: db } = await import("../apps/web/src/lib/db");
  t.after(async () => { await db.$disconnect(); });
  const { publishReport, castBallot } = await import("../apps/web/src/lib/civic-writes");
  const { drain, enqueue, requestRefresh } = await import("../apps/web/src/lib/outbox");
  const { recordSupport } = await import("../apps/web/src/lib/petition-write");
  const { projectCivic } = await import("../apps/web/src/lib/project-civic");
  const { GET } = await import("../apps/web/src/app/api/feed/route");
  const { rankedProfiles } = await import("../apps/web/src/lib/profile-graph");
  assert.deepEqual(await rankedProfiles(100), []);
  const actor = "fixture-actor";
  await db.phoneIdentity.create({ data: { anonId: "jn-test0001", phoneHash: actor, phoneHint: "01" } });
  const key = "report-request-0001";
  const report = { title: "Street", body: "$literal text", type: "problem", locationLevel: "city", city: "Pune" };
  const publish = () => publishReport(db, actor, key, report, ["crosswalk"]);
  await db.$executeRawUnsafe("CREATE TRIGGER fail_job BEFORE INSERT ON ProjectionJob BEGIN SELECT RAISE(ABORT, 'test'); END");
  await assert.rejects(publish());
  assert.equal(await db.citizenReport.count(), 0);
  assert.equal(await db.writeReceipt.count(), 0);
  await db.$executeRawUnsafe("DROP TRIGGER fail_job");
  const pair = await Promise.all([publish(), publish()]);
  assert.deepEqual(pair.map((r) => r.kind).sort(), ["created", "existing"]);
  assert.equal((await publishReport(db, actor, key, { ...report, title: "Edited" }, [])).kind, "conflict");
  const source = await db.citizenReport.findFirstOrThrow();
  assert.equal(await db.projectionJob.count(), 1);
  const { id } = source;
  const { GET: receipt } = await import("../apps/web/src/app/api/reports/route");
  const { replaceSession, SESSION_COOKIE } = await import("../apps/web/src/lib/session");
  const lookup = async (who: string) => {
    const token = await db.$transaction(tx => replaceSession(tx, who));
    return receipt(new Request("https://example.test/api/reports", {
      headers: { "Idempotency-Key": key, Cookie: SESSION_COOKIE + "=" + token },
    }));
  };
  assert.equal((await lookup("unrelated")).status, 404);
  const accepted = await lookup(actor);
  assert.equal(accepted.headers.get("cache-control"), "private, no-store");
  const info = await accepted.json();
  assert.deepEqual(Object.keys(info).sort(), ["acceptedAt", "removed", "reportId"]);
  assert.equal(info.reportId, id);
  assert.equal(info.removed, false);
  await db.publicDemand.create({ data: { id: "d", title: "Title", body: "Text", ask: "Ask", locationLevel: "city" } });
  const sign = () => recordSupport(db, { demandId: "d", voterKey: actor }, "d:1");
  await sign();
  await sign();
  const { publication } = await import("../apps/web/src/lib/ballot-definition");
  await db.proposal.create({ data: { ballotDefinition: { create: publication({})! }, id: "p", title: "Transit", description: "Better transit",
    voteType: "likert", benefits: "[]", argumentsFor: "[]", argumentsAgainst: "[]" } });
  const base = { title: "Test", description: "Fixture", voteType: "likert", benefits: "[]",
    argumentsFor: "[]", argumentsAgainst: "[]" };
  await db.proposal.create({ data: { ...base, id: "legacy" } });
  assert.equal(await castBallot(db, "legacy", actor, "support", "legacy-request"), "review");
  const closed = publication({ closesAt: "2020-01-02T00:00:00Z" }, new Date("2020-01-01"))!;
  await db.proposal.create({ data: { ...base, id: "closed", ballotDefinition: { create: closed } } });
  assert.equal(await castBallot(db, "closed", actor, "support", "closed-request", "closed:1"), "closed");
  assert.equal(await castBallot(db, "p", actor, "support", "stale-request", "p:0"), "invalid");
  await assert.rejects(db.proposal.update({ where: { id: "p" }, data: { title: "Changed" } }));
  await assert.rejects(db.ballotDefinition.update({ where: { proposalId: "p" }, data: { closesAt: "changed" } }));
  assert.equal(await db.vote.count(), 0);
  assert.equal(await db.writeReceipt.count({ where: { operation: "ballot.cast" } }), 0);
  await db.vote.create({ data: { proposalId: "p", voterKey: "private-legacy", choice: "broken" } });
  assert.equal(await castBallot(db, "p", actor, "invalid", "invalid-request", "p:1"), "invalid");
  assert.equal(await castBallot(db, "p", actor, "support", "missing-request"), "invalid");
  await castBallot(db, "p", actor, "support", "original-request", "p:1");
  assert.equal(await castBallot(db, "p", actor, "support", "original-request", "p:0"), "invalid");
  await castBallot(db, "p", actor, "neutral", "modified-request", "p:1");
  assert.equal(await castBallot(db, "p", actor, "support", "original-request", "p:1"), "existing");
  assert.equal(await castBallot(db, "p", actor, "oppose", "original-request", "p:1"), "conflict");
  assert.equal((await db.vote.findFirstOrThrow({ where: { voterKey: actor } })).choice, '"neutral"');
  assert.equal((await db.proposal.findUniqueOrThrow({ where: { id: "p" } })).totalVotes, 1);
  const { GET: poll } = await import("../apps/web/src/app/api/votes/[id]/route");
  const result = await (await poll(new Request("https://example.test/api/votes/p"),
    { params: Promise.resolve({ id: "p" }) })).json();
  assert.equal(result.ballot.state, "paused"); // production profile retains readable results
  assert.equal(result.ballot.definitionId, "p:1");
  assert.equal(result.ballot.policyJson, undefined);
  assert.equal(result.liveVotes, 1);
  assert.equal(result.excludedVotes, 1);
  assert.equal(result.results.neutral, 100);
  assert.doesNotMatch(JSON.stringify(result), /private-legacy|broken|voterKey|fixture-actor/);
  assert.equal(await db.projectionJob.count(), 4);
  const failed = await drain(db, projectCivic);
  assert.ok(failed.failed);
  const feed = await GET(new Request("https://example.test/api/feed?type=report&city=Pune"));
  const json = await feed.json();
  assert.equal(json.degraded, true);
  assert.equal(json.posts[0].refId, id);
  assert.equal(json.posts.length, 1);
  assert.equal(json.posts[0].body, undefined);
  assert.equal((await GET(new Request("https://example.test/api/feed?hot=1"))).status, 503);
  assert.ok(!JSON.stringify(json).includes(actor));
  const memory = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1", dbName: "fixture" } });
  t.after(async () => { await mongoose.disconnect(); await memory.stop(); });
  process.env.MONGODB_URI = memory.getUri("fixture");
  const { Activity, Trend, FeedPost } = await import("../apps/web/src/lib/mongo-models");
  const release = () => db.projectionJob.updateMany({ where: { deliveredAt: null }, data: { availableAt: new Date(0) } });
  await release();
  const interrupted = await drain(db, async (job) => {
    await projectCivic(job);
    throw new Error("lost acknowledgement");
  });
  assert.ok(interrupted.failed);
  assert.equal(await FeedPost.countDocuments(), 1);
  await release();
  await Promise.all([drain(db, projectCivic), drain(db, projectCivic)]);
  assert.equal(await db.projectionJob.count({ where: { deliveredAt: null } }), 0);
  assert.equal(await FeedPost.countDocuments(), 3);
  assert.equal(await Activity.countDocuments(), 3);
  assert.equal((await Trend.findOne({ term: "#crosswalk" }))?.score, 2);
  assert.equal((await FeedPost.findOne({ refId: "p" }))?.votes, 1);
  assert.equal((await FeedPost.findOne({ refId: "d" }))?.votes, 1);
  assert.equal((await FeedPost.findOne({ refId: id }))?.body, report.body);
  await FeedPost.deleteOne({ refId: id });
  await requestRefresh(db, "report", id);
  assert.equal((await drain(db, projectCivic)).delivered, 1);
  assert.equal(await FeedPost.countDocuments({ refId: id }), 1);
  assert.equal(await Activity.countDocuments(), 3);
  assert.equal((await Trend.findOne({ term: "#crosswalk" }))?.score, 2);
  await db.$transaction(async (tx) => {
    await tx.citizenReport.delete({ where: { id } });
    await enqueue(tx, "report", id, "remove");
  });
  assert.equal((await publish()).kind, "removed");
  const removed = await (await lookup(actor)).json();
  assert.deepEqual(removed, { ...info, removed: true });
  await assert.rejects(requestRefresh(db, "report", id));
  const duringLag = await GET(new Request("https://example.test/api/feed?type=report"));
  assert.equal((await duringLag.json()).posts.length, 0);
  await drain(db, projectCivic);
  await projectCivic(await db.projectionJob.findFirstOrThrow({ where: { effect: "publish" } }));
  assert.equal(await FeedPost.countDocuments({ refId: id }), 0);
  assert.equal(await Activity.countDocuments({ href: "/reports/" + id }), 0);
  const orphan = await FeedPost.create({
    type: "discussion", title: "Orphan", excerpt: "Standalone", href: "/p/fixture",
    authorAnonId: "jn-xxxxxxxx",
  });
  const { GET: readPost } = await import("../apps/web/src/app/api/feed/[id]/route");
  const getOrphan = () => readPost(new Request("https://example.test/api/feed/" + orphan.id),
    { params: Promise.resolve({ id: String(orphan.id) }) });
  assert.equal((await getOrphan()).status, 404);
  const afterOrphan = await (await GET(new Request("https://example.test/api/feed"))).json();
  const replace = (choice: string, key: string) => castBallot(db, "p", actor, choice, key, "p:1");
  const race = await Promise.all([replace("support", "race-one"), replace("oppose", "race-two")]);
  assert.deepEqual(race, ["recorded", "recorded"]);
  assert.equal(await db.vote.count({ where: { proposalId: "p", voterKey: actor } }), 1);
  assert.equal((await db.proposal.findUniqueOrThrow({ where: { id: "p" } })).totalVotes, 1);
  const prior = await db.vote.findFirstOrThrow({ where: { voterKey: actor } });
  assert.equal(await replace("support", "race-one"), "existing");
  assert.equal(await replace("oppose", "race-two"), "existing");
  assert.deepEqual(await db.vote.findFirstOrThrow({ where: { voterKey: actor } }), prior);
  assert.ok(!afterOrphan.posts.some((p: { title: string }) => p.title === "Orphan"));

});
