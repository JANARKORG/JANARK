import { ballotState, publication } from "../apps/web/src/lib/ballot-definition";
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../apps/web/src/generated/prisma/client";
import { ballotChoice, tallyBallots } from "../apps/web/src/lib/ballot";
import { applyFixtureMigrations } from "./fixture-migrations";
import { publicDemand } from "../apps/web/src/lib/public-demand";
import { closePetition, editPetition, recordSupport, unsignedDemand } from "../apps/web/src/lib/petition-write";
import { allowDevOtpInResponse, assertProductionSecurity } from "../apps/web/src/lib/security-env";

test("reject invalid ballot values and ambiguous definitions", () => {
  const proposal = { voteType: "preference", options: '["Yes","No"]' };
  for (const bad of ["unknown", [], ["Yes", "No"], 1, {}, null]) {
    assert.equal(ballotChoice(proposal, bad), null);
  }
  assert.equal(ballotChoice(proposal, ["Yes"]), "Yes");
  assert.equal(ballotChoice(proposal, "No"), "No");
  for (const options of ["{", "null", '["A","A"]', '["A",""]']) {
    assert.equal(ballotChoice({ ...proposal, options }, "A"), null);
  }
  proposal.voteType = "checklist";
  for (const bad of [[], ["Yes", "Yes"], ["Yes", "Maybe"], "Yes"]) {
    assert.equal(ballotChoice(proposal, bad), null);
  }
  assert.deepEqual(ballotChoice(proposal, ["No", "Yes"]), ["No", "Yes"]);
  proposal.voteType = "likert";
  assert.equal(ballotChoice(proposal, "support"), "support");
  assert.equal(ballotChoice(proposal, "Yes"), null);
});

test("production cannot echo codes or cache a failed configuration check", () => {
  const original = process.env;
  try {
    process.env = { NODE_ENV: "production", EXPOSE_DEV_OTP: "1", ALLOW_OTP_WITHOUT_SMS: "1" };
    assert.equal(allowDevOtpInResponse(), false);
    for (let i = 0; i < 2; i++) assert.throws(assertProductionSecurity, /Development OTP/);
    process.env = { NODE_ENV: "development", EXPOSE_DEV_OTP: "1" };
    assert.equal(allowDevOtpInResponse(), true);
  } finally {
    process.env = original;
  }
});

test("isolated schema checks, atomic signatures, locks and rollback", async () => {
  const dir = mkdtempSync(join(tmpdir(), "janark-check-"));
  const file = join(dir, "fixture.db");
  const url = `file:${file}`;
  const env = { ...process.env, DATABASE_URL: url };
  const cli = "node_modules/.bin/prisma";
  const args = ["migrate", "diff", "--to-schema=prisma/schema.prisma"];
  const compare = () => spawnSync(cli, [...args, "--from-config-datasource", "--exit-code"], { env }).status;
  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  try {
    const fixture = new DatabaseSync(file);
    try {
      applyFixtureMigrations(fixture);
      assert.equal(compare(), 0);
      assert.equal(compare(), 0);
      fixture.exec("CREATE TABLE Unexpected (id INTEGER PRIMARY KEY)");
      assert.equal(compare(), 2);
    } finally {
      fixture.close();
    }
    const id = "fixture";
    const input = { demandId: id, voterKey: "synthetic" };
    await db.publicDemand.create({ data: {
      id, title: "Test", body: "Test", ask: "Test", category: "other", locationLevel: "national",
    } });
    const row = await db.publicDemand.findUniqueOrThrow({ where: { id } });
    const privateRow = { ...row, authorHash: "internal", supports: [input] };
    const response = publicDemand(privateRow);
    assert.equal(response.id, id);
    assert.ok(!("authorHash" in response) && !("supports" in response));
    const fields = { title: "Edited", body: "Revised body", ask: "Revised ask" };
    const edited = await editPetition(db, id, 1, fields);
    assert.equal(edited?.revision, 2);
    assert.equal((await recordSupport(db, input, response.versionId)).kind, "stale");
    assert.equal((await recordSupport(db, input, "another:2")).kind, "stale");
    assert.equal(await db.demandSupport.count(), 0);
    const versions = await db.petitionVersion.findMany({ where: { demandId: id }, orderBy: { revision: "asc" } });
    assert.deepEqual(versions.map((v) => JSON.parse(v.snapshot!).ask), ["Test", "Revised ask"]);
    await assert.rejects(db.petitionVersion.updateMany({ data: { snapshot: "changed" } }));
    await assert.rejects(db.demandSupport.create({ data: { ...input, revision: 1 } }));
    const key = publicDemand(edited!).versionId;
    const receipts = await Promise.all([recordSupport(db, input, key), recordSupport(db, input, key)]);
    assert.deepEqual(receipts.map((r) => r.kind).sort(), ["created", "existing"]);
    assert.deepEqual(receipts[0].receipt, receipts[1].receipt);
    assert.equal(receipts[0].receipt?.versionId, key);
    assert.deepEqual(Object.keys(receipts[0].receipt!).sort(), ["signedAt", "versionId", "wording"]);
    assert.equal(await editPetition(db, id, 2, fields), null);
    await assert.rejects(db.publicDemand.update({
      where: { id }, data: { target: "other", revision: { increment: 1 } },
    }));
    await assert.rejects(db.demandSupport.updateMany({ data: { revision: 1 } }));
    assert.equal((await db.publicDemand.deleteMany({ where: unsignedDemand(id) })).count, 0);
    await assert.rejects(db.publicDemand.delete({ where: { id } }));
    await db.publicDemand.create({ data: {
      id: "unsigned", title: "Test", body: "Test", ask: "Test", locationLevel: "city",
    } });
    await db.publicDemand.delete({ where: { id: "unsigned" } });
    assert.equal(await db.petitionVersion.count({ where: { demandId: "unsigned" } }), 0);
    await db.publicDemand.update({ where: { id }, data: { status: "closed" } });
    assert.equal((await recordSupport(db, { demandId: id, voterKey: "second" }, key)).kind, "closed");
    await db.publicDemand.update({ where: { id }, data: { status: "gathering" } });
    await db.$executeRawUnsafe("CREATE TRIGGER injected BEFORE UPDATE ON PublicDemand BEGIN SELECT RAISE(ABORT, 'injected'); END");
    await assert.rejects(recordSupport(db, { demandId: id, voterKey: "second" }, key));
    assert.equal(await db.demandSupport.count(), 1);
    assert.equal((await db.publicDemand.findUniqueOrThrow({ where: { id } })).supportCount, 1);
    assert.equal(await db.projectionJob.count({ where: { effect: "support" } }), 1);
    await db.$executeRawUnsafe("DROP TRIGGER injected");
    await db.phoneIdentity.create({ data: { anonId: "jn-test0001", phoneHash: "owner", phoneHint: "01" } });
    const createOwned = (id: string) => db.publicDemand.create({ data: {
      id, title: "Test", body: "Original", ask: "Ask", locationLevel: "city", authorHash: "owner",
    } });
    const draft = await createOwned("closure");
    assert.equal(await closePetition(db, { ...draft, revision: 2 }), null);
    assert.equal(await closePetition(db, { ...draft, authorHash: "different" }), null);
    await db.$executeRawUnsafe("CREATE TRIGGER fail_close BEFORE INSERT ON ProjectionJob BEGIN SELECT RAISE(ABORT, 'queue unavailable'); END");
    await assert.rejects(closePetition(db, draft));
    await db.$executeRawUnsafe("DROP TRIGGER fail_close");
    assert.equal((await db.publicDemand.findUniqueOrThrow({ where: { id: draft.id } })).status, "open");
    const closed = await closePetition(db, draft);
    assert.ok(closed);
    assert.equal(publicDemand(closed).acceptingSignatures, false);
    assert.equal(await closePetition(db, draft), null);
    assert.equal(await editPetition(db, draft.id, 1, fields), null);
    assert.equal((await db.publicDemand.deleteMany({ where: unsignedDemand(draft.id) })).count, 0);
    assert.equal(await db.projectionJob.count({ where: { entityId: draft.id, effect: "refresh" } }), 1);
    for (const first of ["sign", "close"]) {
      const petition = await createOwned("closure-" + first);
      const sign = () => recordSupport(db, { ...input, demandId: petition.id }, petition.id + ":1");
      const close = () => closePetition(db, petition);
      const [signature, result] = first === "sign" ? await Promise.all([sign(), close()])
        : await Promise.all([close(), sign()]).then(([c, s]) => [s, c] as const);
      assert.equal(result?.status, "closed");
      const final = await db.publicDemand.findUniqueOrThrow({ where: { id: petition.id } });
      assert.equal(final.revision, 1);
      assert.equal(final.supportCount, signature.kind === "created" ? 1 : 0);
      const retry = await sign();
      if (signature.kind === "created") {
        assert.equal(retry.kind, "existing");
        assert.deepEqual(retry.receipt, signature.receipt);
      } else {
        assert.equal(signature.kind, "closed");
        assert.equal(retry.kind, "closed");
      }
    }
    for (const editFirst of [true, false]) {
      const demandId = "race-" + editFirst;
      const draft = await db.publicDemand.create({ data: {
        id: demandId, title: "Race", body: "Initial", ask: "Original", locationLevel: "city",
      } });
      const sign = () => recordSupport(db, { ...input, demandId }, publicDemand(draft).versionId);
      const edit = () => editPetition(db, demandId, 1, fields);
      const [signature, revision] = editFirst
        ? await Promise.all([edit(), sign()]).then(([r, s]) => [s, r] as const)
        : await Promise.all([sign(), edit()]);
      assert.equal(signature.kind, revision ? "stale" : "created");
      const final = await db.publicDemand.findUniqueOrThrow({ where: { id: demandId } });
      assert.equal(final.ask, revision ? "Revised ask" : "Original");
      assert.equal(final.supportCount, revision ? 0 : 1);
    }
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("legacy signatures remain unknown even after new signatures", async () => {
  const dir = mkdtempSync(join(tmpdir(), "consent-legacy-"));
  const file = join(dir, "fixture.db");
  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: "file:" + file }) });
  try {
    const fixture = new DatabaseSync(file);
    try {
      applyFixtureMigrations(fixture, () => fixture.exec(`
        INSERT INTO PublicDemand (id,title,body,ask,locationLevel,updatedAt,supportCount)
        VALUES ('old','Title','Text','Current ask','city',CURRENT_TIMESTAMP,9);
        INSERT INTO DemandSupport (id,demandId,voterKey) VALUES ('prior','old','alice');
      `));
    } finally { fixture.close(); }
    const prior = await recordSupport(db, { demandId: "old", voterKey: "alice" }, "old:1");
    assert.equal(prior.kind, "existing");
    assert.equal(prior.receipt?.wording, "unknown");
    assert.equal(prior.receipt?.versionId, null);
    assert.equal(await db.projectionJob.count(), 0);
    const result = await recordSupport(db, { demandId: "old", voterKey: "bob" }, "old:1");
    assert.equal(result.kind, "created");
    assert.equal(result.receipt?.versionId, "old:1");
    assert.equal(publicDemand(result.demand!).historicalSupportCount, 1);
    assert.equal(publicDemand(result.demand!).currentVersionSupportCount, 1);
    const legacy = await db.petitionVersion.findFirstOrThrow({ where: { revision: 0 } });
    assert.equal(legacy.snapshot, null);
    assert.equal(legacy.previousReportedCount, 9);
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checklist percentages use valid participants and preserve zero options", () => {
  const poll = { voteType: "checklist", options: '["A","B","C","जल"]' };
  const rows = ['["A","B","C"]', '["A","B"]', '["A","C"]', '["A"]', '["B"]',
    '["A","A"]', '["unknown"]', '[]', 'null', '{', '"A"'].map(choice => ({ choice }));
  assert.deepEqual(tallyBallots(poll, rows), {
    liveVotes: 5, excludedVotes: 6, results: { A: 80, B: 60, C: 40, "जल": 0 },
  });
  assert.deepEqual(tallyBallots(poll, []), { liveVotes: 0, excludedVotes: 0, results: null });
  assert.deepEqual(tallyBallots({ ...poll, options: "{" }, rows),
    { liveVotes: 0, excludedVotes: rows.length, results: null });
  assert.deepEqual(tallyBallots({ ...poll, voteType: "preference" },
    [{ choice: '["A","B"]' }, { choice: '["जल"]' }]),
    { liveVotes: 1, excludedVotes: 1, results: { A: 0, B: 0, C: 0, "जल": 100 } });
});

test("ballot windows include opening, exclude closing and fail closed on unknown policy", () => {
  const now = new Date("2026-12-29T00:00:00Z");
  const opensAt = "2027-01-01T00:00:00Z";
  const closesAt = "2027-01-02T00:00:00Z";
  const def = publication({ opensAt, closesAt }, now)!;
  assert.equal(ballotState(def, now), "scheduled");
  assert.equal(ballotState(def, new Date(opensAt)), "open");
  assert.equal(ballotState(def, new Date(closesAt)), "closed");
  assert.equal(ballotState({ ...def, policyVersion: 2 }, now), "review");
  assert.equal(ballotState({ ...def, policyJson: "{}" }, now), "review");
  assert.equal(ballotState(null), "review");
  for (const input of [{ eligibility: "anyone" }, { opensAt, closesAt: opensAt },
    { closesAt: "2027-02-30T00:00:00Z" }, { opensAt: "2027-01-01" }, { closesAt: now.toISOString() }]) {
    assert.equal(publication(input, now), null);
  }
});
