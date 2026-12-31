# SQLite reconciliation and recovery

Use this runbook with the [release plan](improvement-plan.md) and migration [20261229090000](../prisma/migrations/20261229090000_reconcile_civic_schema/migration.sql). The ten preceding migrations are unchanged. Run commands from the repository root with Node 22.13+ and installed dependencies. All paths below refer to disposable restores. No script here authorizes a production rollout.

## Before selecting a path

1. Identify the operator, write freeze, application revision, actual SQLite path, Mongo database, object storage and all writers. Record a recovery target and a rollback owner.
2. Obtain a consistent SQLite backup using SQLite's backup interface or an equivalent coordinated snapshot. A file copied while a WAL is active may omit commits. Capture corresponding Mongo and media backups. Protect and restrict all copies as personal data.
3. Restore to an isolated directory with no production service connections. Keep an untouched backup and a separate working restore. Record checksums, integrity checks, row counts, migration history and stable references securely. Do not attach phone, signer or vote data to release logs.
4. Run `npm run validate:migrations` on synthetic fixtures. Run `npm run db:preflight -- /absolute/path/to/restored.db` separately on the working restore. Preflight opens that file read-only, ignores the application's database URL and builds reference schemas in memory. It never marks migrations applied.

### Diagnose a blocked restore

Run `npm run db:preflight -- --explain /absolute/path/to/restored.db`. The JSON report keeps exit code 2 for review states. Integrity failures stop inspection before schema comparison. The default command still prints only the status for container startup.

- `matches` lists migration endpoints with matching structural metadata. An empty list indicates no match. A match cannot prove data backfills ran or establish historical consent.
- `unfinished` and `checksumMismatch` identify known migration records requiring investigation. Unknown records are counted. `missingRecordsAtMatch` covers gaps through a unique match only. Later migrations are outside that comparison.
- `differencesFromCurrent` compares tables, indexes, foreign keys, views and triggers against the latest replay. Keep the report with the restore record. Inspect the actual SQL and data invariants separately before any baseline decision.

For an unfinished auth migration followed by missing records, check the original failure logs, session schema and identity backfills in isolation. The synthetic rehearsal in `validate:migrations` starts with a proven deployment and simulates missing records. Its ledger edits are fixture setup only. Never infer successful execution from a matching schema alone.

| Result | Operator action |
|---|---|
| `migration-managed-legacy` | The recorded migration prefix and a supported older reference structure match. Review the upgrade on the restore below |
| `migration-managed-current` | Verify zero Prisma drift and references. Do not replay the SQL |
| `review-baseline` | Current physical structure with missing or incomplete ledger. Follow the baseline review below |
| `review-history` | Stop. Reconcile failed, missing or modified migration records with the release history |
| `review-drift` | Stop. Compare differences and prepare a separately reviewed forward repair |
| `review-integrity` or any command error | Stop. Investigate the backup and foreign keys before making changes |

A review result exits with status 2. On a current schema, `review-consent` means petition snapshots, support bindings or counters disagree. Use `--explain` for aggregate counts. Keep writes paused and investigate the preserved records without changing unknown historical wording. Preflight checks structural metadata, ledger checksums, SQLite integrity and foreign keys. It does not prove historical data transformations, custom constraints or external references. Inspect custom SQL, triggers, foreign keys, linked Mongo IDs and any nonstandard tables manually. Never force an unmatched database through a migration by changing the ledger.

## Rehearse the upgrade

For a **new** database, create an empty file with exclusive creation first and provision it with the committed migration chain. The installed Prisma CLI can fail when the file is absent. For an existing **legacy** restore, first verify that the migration has no previously assigned aliases to preserve in any parallel store. Confirm available disk space for the identity table copy, indexes and journal. Keep all writers stopped.

~~~sh
# Replace this example with the absolute path to a disposable working restore.
export DATABASE_URL=file:/absolute/path/to/restored.db
./node_modules/.bin/prisma migrate deploy
./node_modules/.bin/prisma migrate diff --from-config-datasource --to-schema=prisma/schema.prisma --exit-code
npm run db:preflight -- /absolute/path/to/restored.db
~~~

Expect no differences and `migration-managed-current`. Repeat deploy on the restore and confirm no work remains. Compare all pre-existing rows and references, including signed text, supporter keys, ballot JSON, ownership and timestamps. Check the original URLs and representative reads on an isolated app.

The initial reconciliation adds 12 tables and missing columns and indexes. It leaves optional historical public IDs and author attribution unknown. It does not infer ballot intent or the wording seen by a signer. Only PhoneIdentity requires a table copy for the non-null column. Each formerly unassigned identity receives a random `jn-` alias with eight base-36 characters. A uniqueness violation aborts the upgrade. Preserve the before and after snapshots because independently rehearsed aliases will differ.

## Review a schema-push database

Compare against the target Prisma schema with the diff command above and independently inspect all original SQL, data effects and required invariants. A clean schema diff alone does not justify recording applied migrations. Preserve existing public IDs and aliases. If a required conversion is missing, design and test a forward repair before baselining.

On a verified disposable copy only, record each individually proven, missing migration in chronological order with `prisma migrate resolve --applied <exact-directory-name>`. Do not mark an unverified migration applied. Repeat preflight, deploy and diff. Verify the ledger, unchanged application rows and URLs. The automated test uses a known synthetic equivalent, never an operator-supplied database.

## Recovery and release evidence

If interrupted, keep writes paused. Check the ledger for an incomplete migration even when SQLite rolled back the transaction. Preserve the failed copy and compare against the untouched restore. Do not discard accepted writes or overwrite a live database. Rehearse recovery from the consistent backup, reconcile later receipts and verify projection rebuilds independently. Record the incident, repair and measured recovery time. Require release and data owner sign-off before scheduling a real deployment.

## Petition consent migration

The [petition consent migration](../prisma/migrations/20261229110000_petition_consent/migration.sql) follows the durable projection migration. It creates one snapshot of current petition wording for future signatures. Revision zero holds no wording and represents historical uncertainty. The previous displayed count is retained for reconciliation. Counts are recomputed from actual support rows. Review any discrepancy between `previousReportedCount` and `historicalSupportCount` before enabling writes.

A schema-only push cannot create the consent triggers. Never mark this migration applied merely because Prisma reports matching columns. Require `migration-managed-current`, check the trigger definitions and run `npm run validate:containment` on disposable fixtures. The Docker startup check now requires this preflight result. Rehearse startup timing on a representative restore because the integrity scan reads the database.

Preserve old links and original support IDs, signer records and timestamps. Verify historical receipts have no asserted version, current receipts match the displayed version and cached totals exclude unknown consent. If any check fails, keep signing and editing disabled, preserve the failed copy and repair forward.

## Local rehearsal · 29 December 2026

A read-only SQLite backup of the development database produced a checksum-matched disposable restore. The auth migration recorded a duplicate column error. Four later records were absent despite a structural match through the civic reconciliation migration. On the disposable copy only, rehearsing the assumption that those five migrations had taken effect allowed the remaining migrations to deploy twice with zero Prisma drift and a current preflight result. The exercise took approximately six seconds including verification.

Checks covered row counts and original fields across 33 application tables, with the old positive petition aggregate checked separately against the revision-zero record. Existing signatures retained revision zero and unknown wording. Temporary copies were discarded. The source ledger remains blocked. This exercise does not prove the historical backfills ran, authorize a baseline, or establish a production recovery time.

A second isolated rehearsal included `20261229120000_ballot_definition`. Both deploys, the Prisma diff, preflight and preservation checks across 33 application tables passed in 5.62 seconds. The new table intentionally has no historical backfill. Old proposals remain readable with voting paused. Check that a new publication and its definition commit together on a migrated staging database before enabling publication.
