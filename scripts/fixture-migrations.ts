import { readFileSync, readdirSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";

// Prisma schema diffs omit SQLite triggers. Use only with disposable fixtures.
export function applyFixtureMigrations(db: DatabaseSync, beforeConsent?: () => void) {
  const root = "prisma/migrations";
  const dirs = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  for (const dir of dirs) {
    if (dir === "20261229110000_petition_consent") beforeConsent?.();
    db.exec(readFileSync(root + "/" + dir + "/migration.sql", "utf8"));
  }
}
