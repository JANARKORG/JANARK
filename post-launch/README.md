# Communities and Events · local Janark application

The web application now owns the domain services, route handlers and UI. This directory holds the disposable preview launcher, development migrations, Prisma fragments and tests. The January migration chain does not include these changes.

## Run on a developer machine

Use the existing Janark checkout with Node 24, installed workspace dependencies, generated web Prisma client, local Playwright Chromium and a cached MongoDB binary for mongodb-memory-server. No external accounts, cloud services or new package installs are required on the tested Mac. From the Janark repository root run

    node post-launch/dev.mjs

Open [Communities](http://localhost:3317/unreleased/communities) or [Events](http://localhost:3317/unreleased/events). For a different port use the same PARTICIPATION_PORT on the launcher and browser test. Use separate browser profiles for different actors. Localhost cookies can be shared across ports. Do not use a profile signed into another Janark server.

The launcher makes a source snapshot under .next, a fresh temporary SQLite store and a local ephemeral MongoDB database. It does not read the application .env, contact SMS providers, apply SQL to an existing store or seed production. The child receives a restricted environment. Each launch gets new salts, a new database, an eight-hour development policy and two synthetic places. Restart to pick up source edits. The preview prints the temporary directory. Keep it private. Stop with Ctrl+C. Normal shutdown cleans up both the SQLite store and the ignored source snapshot. Forced shutdown can leave either on disk. Never put real personal data here.

On other platforms set MONGOMS_SYSTEM_BINARY to a trusted, locally installed mongod compatible with the existing test runner. Downloads are disabled. JANARK_TEST_MONGO_OFFLINE=1 simulates a Mongo outage. Existing Mongo-only pages may fail in that mode.

| Synthetic number | Purpose |
|---|---|
| 0000000000 | First platform reviewer |
| 0000000003 | Second reviewer for independent decisions |
| 0000000004 | Development organisation fixture |
| 0000000001, 0000000002 | Citizen organiser and separate participant |

Use the local OTP displayed in the login form. Never use these fixtures outside the disposable preview. The ordinary application and production have no preview grants. Modify only the temporary policy.json for failure testing. Turning off a module does not require deleting its records. The server checks settings on requests, while navigation refreshes periodically.

## Exercise the application

1. Submit a community request and an event using different forms. Community rules and the event schedule are required. Use a future time in India. An independent event needs no community. Saving a draft currently requires completing both input steps.
2. In a different browser profile sign in as a reviewer. Open My communities or My events. Inspect the submission and enter a review reason. Supply a unique lowercase community slug. Return for changes, reject or approve. An organiser cannot approve their own request.
3. Browse as a guest, choose Join or Register, complete OTP and confirm. Membership and registration remain independent. An approval-required group exposes a scoped join queue. Approval-required event registrations expose opaque requests to the organiser without attendee identities.
4. Open Manage on an event to propose a community slug. Open Manage as that community's owner and accept it. Repeat for another group. Unlink just one from either side. Registration and schedule belong to the event alone.
5. In a community, link an eligible civic public ID. The service reuses Janark's publicSource resolver. Local removal hides the reference only. Open About to report an issue. Reviewers can restrict a listing, a different reviewer can restore it and a reporter can appeal dismissal.
6. Transfer ownership to an existing member by their Janark ID. They must explicitly accept before the current owner loses the role. Offers expire after one day. The last owner must transfer or archive before leaving.
7. Use /unreleased/communities/privacy and /unreleased/events/privacy for private exits even if directory access is paused. The platform authentication and global write stops remain binding.

A sensitive event needs no registration. Peaceful criticism, support and opposition are equally eligible for review. Party campaigning, electoral promotion, harassment, threats and publication of private information are prohibited. Only synthetic data is appropriate while review and retention safeguards remain under development.

## Tests

Use a fresh preview for the integration tests. Repeated runs can legitimately hit OTP limits.

    node --test post-launch/tests/*.test.mjs
    PARTICIPATION_PORT=3317 node --test post-launch/preview.test.mjs
    BASE_URL=http://localhost:3317 npm run validate:smoke
    npm run typecheck
    npm run validate:capabilities
    npm run validate:migrations
    npm run validate:auth
    npm run validate:moderation
    npm run validate:feed
    npm run validate:containment
    npm run validate:telemetry
    MONGOMS_RUNTIME_DOWNLOAD=false MONGOMS_SYSTEM_BINARY=/path/to/cached/mongod npm run validate:projections

Export the current OpenAPI 3.1 preview from the shared module.

    node --input-type=module -e "import { contract } from './apps/web/src/lib/participation/contract.mjs'; console.log(JSON.stringify(contract,null,2))"

## Verification record · 30 December 2026

| Executed | Actual outcome |
|---|---|
| Node module tests | 30 passed, zero failed or skipped. Includes worker concurrency, privacy, receipt rollback, cursors, visibility, contract checks and migration interruptions. |
| Chromium integration via actual Next.js routes | 2 passed, zero failed or skipped. OTP, explicit confirmation, drafts, independent review, approval, transfer, multi-community links, notice preservation, registration changes, private saving, restrictions and re-review. Width checks at 320, 360, 768 and 1440 CSS pixels across the scenarios. |
| January migration / capability / auth / moderation / feed / containment / projection suites | 7 / 2 / 1 / 1 / 1 / 6 / 1 tests passed respectively. The initial capability run failed on the disabled response code. The fix retains the original 39-handler assertion and separately verifies six disabled writes. |
| Telemetry | 40 successful checks. No notification transport is enabled or tested. |
| Smoke against disposable Mongo | Runner reported 50/50. Four detail cases were marked empty-list skips for demands, reports, issues and proposals. Count 46 exercised, four skipped. |
| Mongo outage smoke | 47/50 reported, including the same four skips. The three original HTTP 500 errors were subsequently fixed. With Mongo offline, discussions and dashboard return a typed 503 and anonymous feed POST returns 401. See the dedicated offline check in the [release evidence](../docs/improvement-plan.md#blocker-and-high-priority-evidence--30-december). |
| TypeScript and focused ESLint | Web typecheck and lint of the participation components and service files passed. No native build, production deployment, screen-reader certification or full accessibility audit. |

Earlier browser attempts exposed a login-dialog selector issue and registration locator mismatch. Both were corrected before the passing runs. Local development uses Next.js Turbopack on localhost. Webpack failed on existing Mongo worker dependencies, and using a numeric hostname caused a portal rewrite loop.

## What still blocks release

- SQL is authoritative. Existing auth, guards and canonical lookup use Prisma. Transactional participation services currently use better-sqlite3 on that same disposable file. Development migrations have checksums and interruption tests, but are outside the production migration chain. Reconcile and review the migration ledger, partial indexes, triggers, writer locking, recovery and production database adapter before any promotion.
- Event and community management currently use scoped workspace commands. The contract describes the operations, but workspace responses have broad object schemas. Finish per-command DTO validation, generated client parity and stable pagination for every nested queue. Mine and join requests now use SQL keyset pagination. Use following=1 on /api/communities/mine for the Following tab. Cursors are opaque and scoped to the account, list, group and filter. Restart at page one after a preview restart. Nested workspace queues still need pagination.
- The preview supports named reviewers, local hiding and global restrictions. Complete transfer-to-platform custody, deletion and legal-hold handling, rejected membership and application appeals, conflict review, anti-abuse drills and staffed moderation before participation. No real organisation verification service is active.
- Event safety depends on manual review. Permission and advisory text are organiser-declared. Independent source verification, sensitive registration authorisation and richer update review are outstanding. Keep sensitive registration, notifications, uploads and profiling off. The scheduler implements local expiry only. Validate retention and purge of all derived copies before using real accounts.
- Geographic discovery uses synthetic places. Complete real hierarchy review, multi-area links and multilingual search. The community feed links eligible SQL records. Mongo-only discussions and full inline engagement integration remain outside this increment.
- Verify interrupted OTP after a hard reload, full keyboard and assistive technology use, localisation, native applications and outage recovery separately. No public or internal deployment approval is implied.

## Reset and populate the local preview

Stop the previous launcher with Ctrl+C. From the repository root start a new disposable instance, then run the read-only check in a second terminal before adding any other content.

    PARTICIPATION_PORT=3320 node post-launch/dev.mjs --seed
    PARTICIPATION_PORT=3320 node --test post-launch/seed-preview.test.mjs

Wait for “Preview fixtures ready”. The three synthetic authors use local test numbers 0000000001, 0000000002 and 0000000004 with the displayed development OTP. Each publishes a notice and a discussion, owns a community, hosts an event and joins another author's group and event. The launcher also creates its usual three support identities. Dates are relative to launch and public IDs change each run.

Omit --seed for the baseline preview with only the built-in test identities and places. Both modes create new stores. Normal shutdown removes the launcher's temporary SQLite directory and source snapshot and stops ephemeral MongoDB. A crash or forced shutdown can leave files behind. Seed mode requires local MongoDB support and verifies the launcher's unique snapshot before writing. It cannot target a supplied database URL.

## Discovery redesign

The [verification record and screenshot gallery](../docs/discovery-review.md) covers the four discovery modules. Run the browser check on a fresh seeded preview before running tests that add posts. It overwrites the development screenshots.

    PARTICIPATION_PORT=3320 node post-launch/discovery-check.mjs

Run the existing OTP integration tests on a separate **fresh unseeded launch** after stopping the seeded preview. Those tests publish records, change participation state and use the local verification quota. Do not turn down rate limits to make repeated runs pass.

## Communication preview

Start a fresh disposable instance with `PARTICIPATION_PORT=3320 node post-launch/dev.mjs --seed`. Use the preview's existing local phone verification flow and synthetic accounts. Open /unreleased/messages or /unreleased/notifications. Type @, # or ./notice/bus in the composer. Restart the disposable launcher after schema changes. Do not point the launcher at an existing database.

See [architecture, tests and limitations](../docs/communication-review.md) and [OpenAPI export](communication/openapi.mjs).

### Populated local network

From the repository root run `PARTICIPATION_PORT=3320 node post-launch/dev.mjs --network`. Wait for `Network: ready`, then run `PARTICIPATION_PORT=3320 node post-launch/verify-network.mjs` in another terminal before manually changing data. Open http://localhost:3320/unreleased. Use 0000000100 through 0000000146 with the development OTP for the 47 demo profiles. Three existing preview identities complete the network.

Each run creates a fresh disposable network with four distinct post types per author, 25 posts per type, random follows, ten communities, twenty linked events, registrations, votes, signatures, comments, replies and message requests. Setup sessions expire after 15 minutes and are removed when population completes. Stopping the launcher discards the preview. Restarting randomizes the data. Use the default local MongoDB preview for discussions.
