import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

export const reconciliation = "20261229090000_reconcile_civic_schema";
const root = "prisma/migrations";
export const history = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory()).map((d) => d.name).sort();
const sql = (name) => readFileSync(join(root, name, "migration.sql"), "utf8");

// Compare structural metadata, independent of the order columns were added.
// Keep this conservative. Unknown indexes, triggers and views require review.
function signature(db) {
  const tables = db.prepare(`SELECT name FROM sqlite_schema WHERE type='table'
    AND name NOT GLOB 'sqlite_*' AND name <> '_prisma_migrations' ORDER BY name`).all();
  const objects = db.prepare(`SELECT type, name, sql FROM sqlite_schema
    WHERE type IN ('view','trigger') ORDER BY type, name`).all();
  return JSON.stringify([objects, tables.map(({ name }) => [
    name,
    db.prepare('SELECT name, type, "notnull", dflt_value, pk, hidden FROM pragma_table_xinfo(?) ORDER BY name').all(name),
    db.prepare('SELECT * FROM pragma_foreign_key_list(?) ORDER BY id, seq').all(name),
    db.prepare('SELECT name, "unique", origin, partial FROM pragma_index_list(?) ORDER BY name').all(name)
      .map((index) => [index, db.prepare('SELECT name, "desc", coll, key FROM pragma_index_xinfo(?) ORDER BY seqno').all(index.name)]),
  ])]);
}

// Check evidence without outputting names, signatures or petition text.
function consentAudit(db) {
  const fields = ["title","body","ask","target","targetDetail","category","locationLevel",
    "village","town","city","block","district","state","country","mediaUrl","mediaType"];
  const mismatch = fields.map(key =>
    `json_extract(v.snapshot, '$.${key}') IS NOT p."${key}" OR json_type(v.snapshot, '$.${key}') IS NULL`).join(" OR ");
  return db.prepare(`
    WITH counts AS (
      SELECT demandId, count(*) AS total, sum(revision = 0) AS unknown
      FROM DemandSupport GROUP BY demandId
    )
    SELECT
      count(*) FILTER (WHERE p.revision < 1 OR CASE WHEN json_valid(v.snapshot)
        THEN (${mismatch}) ELSE 1 END) AS wordingMismatch,
      count(*) FILTER (WHERE p.supportCount <> coalesce(c.total,0)
        OR p.historicalSupportCount <> coalesce(c.unknown,0)) AS countMismatch,
      (SELECT count(*) FROM PetitionVersion WHERE revision < 0
        OR (revision = 0 AND snapshot IS NOT NULL)
        OR (revision > 0 AND NOT coalesce(json_valid(snapshot),0))) AS invalidVersions,
      (SELECT count(*) FROM DemandSupport s JOIN PublicDemand d ON d.id=s.demandId
        WHERE s.revision <> 0 AND s.revision <> d.revision) AS misplacedConsent
    FROM PublicDemand p
    LEFT JOIN counts c ON c.demandId=p.id
    LEFT JOIN PetitionVersion v ON v.demandId=p.id AND v.revision=p.revision
  `).get();
}

export function inspectSnapshot(file, extension = "") {
  const db = new DatabaseSync(file, { readOnly: true });
  const fixture = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA query_only=ON; BEGIN");
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
        db.prepare("PRAGMA foreign_key_check").get()) return { status: "review-integrity" };
    const ledger = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='_prisma_migrations'").get()
      ? db.prepare("SELECT migration_name, checksum, finished_at FROM _prisma_migrations WHERE rolled_back_at IS NULL ORDER BY migration_name").all()
      : [];
    const split = history.indexOf(reconciliation);
    if (split < 1) throw new Error("Missing reconciliation migration");
    const unfinished = [];
    const checksumMismatch = [];
    const recorded = new Set();
    let unknownEntries = 0;
    for (const row of ledger) {
      const name = row.migration_name;
      if (!history.includes(name)) {
        unknownEntries++;
        continue;
      }
      recorded.add(name);
      if (!row.finished_at) unfinished.push(name);
      if (row.checksum !== createHash("sha256").update(sql(name)).digest("hex")) {
        checksumMismatch.push(name);
      }
    }
    const invalidHistory = unfinished.length || checksumMismatch.length ||
      ledger.some((row, i) => row.migration_name !== history[i]);

    // Compare independently of ledger state. Never execute DDL from the inspected file.
    const actual = signature(db);
    const matches = [];
    for (const name of history) {
      fixture.exec(sql(name));
      if (extension && name === history.at(-1)) fixture.exec(extension);
      if (actual === signature(fixture)) matches.push(name);
    }
    const [objects, tables] = JSON.parse(actual);
    const [expectedObjects, expectedTables] = JSON.parse(signature(fixture));
    const existing = new Map(tables.map(table => [table[0], table]));
    const missingTables = [];
    const changedTables = [];
    for (const table of expectedTables) {
      const name = table[0];
      if (!existing.has(name)) missingTables.push(name);
      else if (JSON.stringify(existing.get(name)) !== JSON.stringify(table)) changedTables.push(name);
      existing.delete(name);
    }

    const physical = matches.length === 1 ? history.indexOf(matches[0]) : -1;
    let status = "review-drift";
    if (invalidHistory || matches.length > 1) status = "review-history";
    else if (physical >= split - 1) {
      if (ledger.length === physical + 1) {
        status = physical === history.length - 1 ? "migration-managed-current" : "migration-managed-legacy";
      } else {
        status = physical === split - 1 || ledger.length > physical + 1
          ? "review-history" : "review-baseline";
      }
    }
    const consent = status === "migration-managed-current" ? consentAudit(db) : null;
    if (consent && Object.values(consent).some(n => n !== 0)) status = "review-consent";
    return {
      status, consent, matches, unfinished, checksumMismatch, unknownEntries,
      missingRecordsAtMatch: physical < 0 ? null : history.slice(0, physical + 1).filter(n => !recorded.has(n)),
      differencesFromCurrent: {
        missingTables, changedTables, extraTableCount: existing.size,
        triggersOrViewsDiffer: JSON.stringify(objects) !== JSON.stringify(expectedObjects),
      },
    };
  } finally {
    db.close();
    fixture.close();
  }
}

export function classifySnapshot(file) {
  return inspectSnapshot(file).status;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const explain = args[0] === "--explain";
  if (explain) args.shift();
  if (args.length !== 1) throw new Error("Supply one isolated SQLite snapshot path");
  const report = inspectSnapshot(args[0]);
  const result = report.status;
  console.log(explain ? JSON.stringify(report, null, 2) : result);
  if (result.startsWith("review-")) process.exitCode = 2;
}
