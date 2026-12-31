import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { classifySnapshot, inspectSnapshot, history, reconciliation } from "./sqlite-preflight.mjs";

const root = "prisma/migrations";
const split = history.indexOf(reconciliation);
assert.ok(split > 0);
const before = history.slice(0, split);
const cli = resolve("node_modules/.bin/prisma");

function fixture(t, names = history) {
  const dir = mkdtempSync(join(tmpdir(), "janark-upgrade-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "fixture.db");
  const config = join(dir, "fixture.config.ts");
  const migrations = join(dir, "migrations");
  mkdirSync(migrations);
  const copy = (name) => cpSync(join(root, name), join(migrations, name), { recursive: true });
  copy("migration_lock.toml");
  names.forEach(copy);
  cpSync("prisma/schema.prisma", join(dir, "schema.prisma"));
  writeFileSync(file, "");
  writeFileSync(config, `export default {
    schema: "./schema.prisma", migrations: { path: "./migrations" },
    datasource: { url: process.env.DATABASE_URL }
  };`);
  const run = (...args) => execFileSync(cli, ["migrate", ...args, "--config", config], {
    env: { ...process.env, DATABASE_URL: "file:" + file }, encoding: "utf8", stdio: "pipe",
  });
  const db = (fn) => {
    const handle = new DatabaseSync(file);
    try { return fn(handle); } finally { handle.close(); }
  };
  const verify = () => {
    run("diff", "--from-config-datasource", "--to-schema=prisma/schema.prisma", "--exit-code");
    assert.equal(classifySnapshot(file), "migration-managed-current");
  };
  return { file, run, db, verify, copy };
}

const sample = `
  INSERT INTO PhoneIdentity (id, phoneHash, phoneHint) VALUES ('a','hash-a','01'),('b','hash-b','02');
  INSERT INTO PublicDemand (id,title,body,ask,locationLevel,updatedAt,supportCount,authorHash)
    VALUES ('p','Title','Text','Original wording','city',CURRENT_TIMESTAMP,1,'hash-a');
  INSERT INTO DemandSupport (id,demandId,voterKey,fullName,postalCode)
    VALUES ('s','p','hash-b','Test Citizen','00000');
  INSERT INTO Proposal (id,title,description,benefits,argumentsFor,argumentsAgainst,voteType,updatedAt,totalVotes)
    VALUES ('q','Poll','Test','[]','[]','[]','preference',CURRENT_TIMESTAMP,1);
  INSERT INTO Vote (id,proposalId,choice,voterKey) VALUES ('v','q','["A","B"]','hash-a');
  INSERT INTO CitizenReport (id,type,title,body,locationLevel,updatedAt)
    VALUES ('r','issue','Road','Evidence','town',CURRENT_TIMESTAMP);
`;

test("clean deploy and repeat deploy have no Prisma drift", (t) => {
  const f = fixture(t);
  f.run("deploy");
  f.run("deploy");
  f.verify();
});

test("populated legacy upgrade preserves every original field and child row", (t) => {
  const f = fixture(t, before);
  f.run("deploy");
  f.db((db) => db.exec(sample));
  assert.equal(classifySnapshot(f.file), "migration-managed-legacy");
  const rows = (db, table) => db.prepare('SELECT * FROM "' + table + '" ORDER BY id').all();
  const saved = f.db((db) => ["PhoneIdentity","PublicDemand","DemandSupport","Proposal","Vote","CitizenReport"]
    .map((table) => [table, rows(db, table)]));
  history.slice(split).forEach(f.copy);
  f.run("deploy");
  f.verify();
  const aliases = f.db((db) => {
    for (const [table, original] of saved) {
      const after = rows(db, table);
      assert.equal(after.length, original.length);
      original.forEach((row, i) => {
        for (const [column, value] of Object.entries(row)) assert.equal(after[i][column], value, table + "." + column);
      });
    }
    const ids = rows(db, "PhoneIdentity").map((r) => r.anonId);
    assert.equal(new Set(ids).size, 2);
    ids.forEach((id) => assert.match(id, /^jn-[a-z0-9]{8}$/));
    assert.equal(rows(db, "PublicDemand")[0].authorAnonId, null);
    assert.equal(rows(db, "PublicDemand")[0].historicalSupportCount, 1);
    assert.equal(rows(db, "DemandSupport")[0].revision, 0);
    const versions = db.prepare("SELECT * FROM PetitionVersion ORDER BY revision").all();
    assert.equal(versions.length, 2);
    assert.equal(versions[0].snapshot, null);
    assert.equal(versions[0].previousReportedCount, 1);
    assert.equal(JSON.parse(versions[1].snapshot).ask, "Original wording");
    assert.throws(() => db.exec("UPDATE PublicDemand SET ask='edited', revision=2"), /locked/);
    assert.throws(() => db.exec("UPDATE DemandSupport SET revision=1"), /transfer/);
    return ids;
  });
  f.run("deploy");
  assert.deepEqual(f.db((db) => rows(db, "PhoneIdentity").map((r) => r.anonId)), aliases);
  f.db((db) => db.exec("UPDATE _prisma_migrations SET checksum='changed'"));
  assert.equal(classifySnapshot(f.file), "review-history");
});

test("interruption rolls back all DDL and preserves historical data", (t) => {
  const f = fixture(t, before);
  f.run("deploy");
  const sql = readFileSync(join(root, reconciliation, "migration.sql"), "utf8");
  f.db((db) => {
    db.exec(sample);
    assert.throws(() => db.exec(sql.replace("COMMIT;", "SELECT * FROM injected_failure; COMMIT;")), /injected_failure/);
    db.exec("ROLLBACK");
    assert.equal(db.prepare("SELECT count(*) n FROM PhoneIdentity").get().n, 2);
    assert.equal(db.prepare("SELECT ask FROM PublicDemand").get().ask, "Original wording");
  });
  assert.equal(classifySnapshot(f.file), "migration-managed-legacy");
});

test("schema-push equivalent requires review and preserves assigned public IDs", (t) => {
  const f = fixture(t);
  // Simulate a push-equivalent pre-consent schema with no ledger or custom triggers.
  const legacy = history.slice(0, history.indexOf("20261229110000_petition_consent"));
  const ddl = legacy.map((name) => readFileSync(join(root, name, "migration.sql"), "utf8")).join("\n");
  f.db((db) => {
    db.exec(ddl);
    db.exec(`INSERT INTO PhoneIdentity (id,phoneHash,phoneHint,anonId) VALUES ('a','hash-a','01','jn-abcd1234');
      INSERT INTO PublicDemand (id,publicId,title,body,ask,locationLevel,updatedAt)
      VALUES ('p','jnk-260101-abc-0001','Test','Body','Ask','city',CURRENT_TIMESTAMP)`);
  });
  const original = readFileSync(f.file);
  assert.equal(classifySnapshot(f.file), "review-baseline");
  assert.deepEqual(readFileSync(f.file), original);
  // Only this known-equivalent synthetic fixture may be baselined automatically.
  for (const name of legacy) f.run("resolve", "--applied", name);
  f.run("deploy");
  f.verify();
  f.db((db) => {
    assert.equal(db.prepare("SELECT anonId FROM PhoneIdentity").get().anonId, "jn-abcd1234");
    assert.equal(db.prepare("SELECT publicId FROM PublicDemand").get().publicId, "jnk-260101-abc-0001");
    db.exec("CREATE TABLE Unexpected (id INTEGER PRIMARY KEY)");
  });
  assert.equal(classifySnapshot(f.file), "review-drift");
});

test("schema-only push without consent triggers cannot pass preflight", (t) => {
  const f = fixture(t);
  const ddl = f.run("diff", "--from-empty", "--to-schema=prisma/schema.prisma", "--script");
  f.db((db) => db.exec(ddl));
  assert.equal(classifySnapshot(f.file), "review-drift");
});

test("unfinished ledger cannot authorize a matching physical schema", (t) => {
  const f = fixture(t);
  f.db(db => {
    for (const name of history.slice(0, split + 1)) {
      db.exec(readFileSync(join(root, name, "migration.sql"), "utf8"));
    }
    db.exec(`CREATE TABLE _prisma_migrations (
      migration_name TEXT, checksum TEXT, finished_at TEXT, rolled_back_at TEXT, logs TEXT
    )`);
    const insert = db.prepare("INSERT INTO _prisma_migrations VALUES (?, 'bad', NULL, NULL, 'private-log')");
    insert.run(history[0]);
    insert.run("private-name");
  });
  const original = readFileSync(f.file);
  const report = inspectSnapshot(f.file);
  assert.equal(report.status, "review-history");
  assert.deepEqual(report.matches, [reconciliation]);
  assert.deepEqual(report.unfinished, [history[0]]);
  assert.deepEqual(report.checksumMismatch, [history[0]]);
  assert.equal(report.unknownEntries, 1);
  assert.ok(report.missingRecordsAtMatch.includes(reconciliation));
  assert.ok(report.differencesFromCurrent.changedTables.includes("PublicDemand"));
  assert.ok(report.differencesFromCurrent.missingTables.includes("PetitionVersion"));
  assert.doesNotMatch(JSON.stringify(report), /private-/);
  assert.deepEqual(readFileSync(f.file), original);
});

test("rehearse a failed auth migration followed by unrecorded schema changes", (t) => {
  const auth = history.indexOf("20260721120000_auth_session_security");
  assert.ok(auth > 0 && auth < split);
  const f = fixture(t, before);
  f.run("deploy");
  f.db(db => db.exec(sample));
  f.copy(reconciliation);
  f.run("deploy");
  f.db(db => {
    db.exec("UPDATE PublicDemand SET publicId='jnk-260101-abc-0001' WHERE id='p'");
    // Simulate the ledger gap only in this newly created, known-good fixture.
    db.prepare("UPDATE _prisma_migrations SET finished_at=NULL WHERE migration_name=?").run(history[auth]);
    db.prepare("DELETE FROM _prisma_migrations WHERE migration_name > ?").run(history[auth]);
  });
  const report = inspectSnapshot(f.file);
  assert.equal(report.status, "review-history");
  assert.deepEqual(report.matches, [reconciliation]);
  assert.deepEqual(report.unfinished, [history[auth]]);
  assert.deepEqual(report.checksumMismatch, []);
  assert.deepEqual(report.missingRecordsAtMatch, history.slice(auth + 1, split + 1));
  // All SQL was applied by deploy above. No real snapshot is eligible for automatic resolution.
  for (const name of history.slice(auth, split + 1)) f.run("resolve", "--applied", name);
  assert.equal(classifySnapshot(f.file), "migration-managed-legacy");
  history.slice(split + 1).forEach(f.copy);
  f.run("deploy");
  f.run("deploy");
  f.verify();
  f.db(db => {
    assert.equal(db.prepare("SELECT publicId FROM PublicDemand WHERE id='p'").get().publicId, "jnk-260101-abc-0001");
    assert.equal(db.prepare("SELECT revision FROM DemandSupport WHERE id='s'").get().revision, 0);
    assert.equal(db.prepare("SELECT snapshot FROM PetitionVersion WHERE demandId='p' AND revision=0").get().snapshot, null);
    assert.equal(db.prepare("SELECT topicTagsJson FROM CitizenReport WHERE id='r'").get().topicTagsJson, "[]");
  });
});

test("startup refuses inconsistent consent even with an intact migration ledger", t => {
  const f = fixture(t);
  f.run("deploy");
  f.db(db => db.exec(`INSERT INTO PublicDemand (id,title,body,ask,locationLevel,updatedAt)
    VALUES ('p','Private title','Text','Ask','city',CURRENT_TIMESTAMP)`));
  f.verify();
  f.db(db => db.exec("UPDATE PublicDemand SET supportCount=1"));
  const report = inspectSnapshot(f.file);
  assert.equal(report.status, "review-consent");
  assert.equal(report.consent.countMismatch, 1);
  assert.ok(!JSON.stringify(report).includes("Private title"));
  f.db(db => {
    db.exec("UPDATE PublicDemand SET supportCount=0");
    const trigger = db.prepare("SELECT sql FROM sqlite_schema WHERE name='petition_version_immutable'").get().sql;
    db.exec("DROP TRIGGER petition_version_immutable; UPDATE PetitionVersion SET snapshot='{}'");
    db.exec(trigger);
  });
  assert.equal(inspectSnapshot(f.file).consent.wordingMismatch, 1);
  assert.equal(classifySnapshot(f.file), "review-consent");
});
