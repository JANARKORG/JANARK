# Janark communication preview · 30 Dec 2026

Development only. No public activation, new service, January migration or release gate change. Stop the preview launcher to discard the database and key. Restart the previous checkout with a fresh disposable database to roll back. Never apply this preview migration to live data.

## Request and data flow

1. The shared Editor keeps plain text and recognises @handles, #topics and ./ searches at token boundaries. Selection inserts a handle, tag or [kind:publicId]. Offsets use UTF-16 code units. The client cancels superseded searches. Preview resolution masks surrounding prose. A sent message or publication includes the full text.
2. POST /api/communication checks the development host, origin, disposable database, key and flags. The server resolves the existing session and checks the account inside the transaction. Only resolve and backlinks permit guests. Optional expected detects account changes. The client never selects its acting account. Responses use private, no-store caching.
3. Search uses existing profiles, community aliases, public SQL records, Mongo discussions, hashtags and the civic registry. Only server-generated links are rendered. The existing publication guard checks supported create and edit actions. Display rechecks availability. No mention creates a vote, signature or membership.
4. Preview migration 005 adds tables, a read view and triggers. CommPending queues SQL source changes. Summary, alerts and backlink reads process up to 40 queued sources. CommLink holds target keys, positions and a source revision. A stale revision cannot serve a backlink. Mongo discussion reconciliation is opportunistic. Backlinks return up to 25 candidates. Private references never enter this index.
5. CommAlert deduplicates actor and source events. Supported events include mentions, references, comments, replies, follows and direct contact activity. Preferences, blocking and current visibility filter delivery. Foreground polling refreshes the UI. A message count represents unread conversations. Read positions advance monotonically.
6. Two seats control conversation access. A new sender gets one pending message until the recipient accepts. Decline prevents immediate recreation. Reuse the same retry key for an identical send. CommMessage seals text and private link metadata with AES-GCM using an ephemeral server key. This is server-readable. Report review checks reviewer eligibility and records access to the single reported message. Do not use real private correspondence.

## Client contract

Export with `node post-launch/communication/openapi.mjs > /tmp/janark-communication.json`. Send a flat JSON command with op and same-origin session cookies. Search returns at most eight items. Use before with the oldest returned sequence for alerts or thread history. For inbox use next. Pages hold 30 alerts, 30 messages or 50 conversations. Treat href as an application path. Use the existing portal path helper. Do not retry mutations blindly. Reauthenticate on 401, refresh state on 409 and back off on 429. A disabled preview returns 503.

Review [flags and budgets](../config/communication.preview.json), [SQL](../post-launch/migrations/005_communication/migration.sql) and [Prisma fragment](../post-launch/communication/models.prisma) together. The schema suite exercises isolated migrations and model drift. Independent release review is outstanding.

## Reproduction and results

Run from the Janark root. Use only synthetic fixtures. Start one fresh seeded preview, wait for seeding, then run the browser tests once per fresh fixture.

```sh
node --test post-launch/tests/*.test.mjs
PARTICIPATION_PORT=3320 node post-launch/dev.mjs --seed
# In a second terminal
PARTICIPATION_PORT=3320 node --test post-launch/seed-preview.test.mjs
PARTICIPATION_PORT=3320 node --test post-launch/communication.test.mjs
node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json
(cd apps/web && ../../node_modules/.bin/eslint src/{app/api/communication,components/communication,lib/communication})
for n in migrations auth moderation capabilities feed containment projections telemetry drafts native smoke features mobile
do
  BASE_URL=http://localhost:3320 npm run validate:$n
done
BASE_URL=http://localhost:3320 npm run validate:smoke
```

- Node tests 38/38, seeded checks 2/2 and Chromium workflow 1/1. No skips. The browser test caught a session hydration mismatch on direct navigation. The fixed page uses a consistent initial render. The rerun passed including the page-error assertion, simultaneous retry, recipient consent, keyboard autocomplete, reporting, mention delivery and backlink.
- TypeScript and scoped ESLint passed. January migrations 7, auth 1, moderation 1, capabilities 2, feed 1, containment 6 and projections 1 passed. Telemetry passed 40 checks. The draft workflow passed. Native contract validation passed 139/139. Features passed 50/50. Smoke initially counted four empty detail lists as skips. After feature fixtures, the repeat passed 50/50 including petition, report, issue and vote details. Mobile validation passed all 30 route and viewport checks.

[Request](screenshots/communication/request.png) · [Autocomplete](screenshots/communication/editor.png) · [Mobile conversation](screenshots/communication/thread-mobile.png) · [Mobile alerts](screenshots/communication/notifications-mobile.png) · [Referenced in](screenshots/communication/backlinks.png)

## Before broader use

- Add durable background reconciliation and complete historical coverage. The Mongo fallback examines only the latest 40 discussions on broad reads. Older references can appear unavailable. A 500-row alert scan can undercount large histories. Replace it with exact permission-aware paging. Profile search and title matching need scale tests.
- Verify each publication path including participation revisions. Extend event and community lifecycle notifications, grouping and delivery preferences. No approved news source is connected. Browser and native push, group messages and attachments remain disabled.
- Complete keyboard, screen reader, touch, IME, undo, failure and load testing across browsers. The browser workflow covers Chromium at 1360 and 360 CSS pixels. Native validation checks existing contracts only.
- Obtain separate privacy, retention, key management, abuse response and migration approvals before considering persistent deployment. No production key handling or cross-device delivery assurance is provided.

## Messages UI validation

Use a fresh disposable preview for the browser suites. The fixtures include synthetic contact requests and reports. Reusing the same accounts or running both suites concurrently can exhaust development OTP limits.

```sh
node --test post-launch/tests/*.test.mjs scripts/sandbox-modules.test.mjs
PARTICIPATION_PORT=3563 node post-launch/dev.mjs --seed
# In a second terminal after Preview fixtures ready
PARTICIPATION_PORT=3563 node --test post-launch/messages-ui.test.mjs
PARTICIPATION_PORT=3563 node --test post-launch/communication.test.mjs
```

At 1024 CSS pixels or wider, the header shortcut opens a compact inbox outside the messages page. Two conversations can be expanded at once. The account-keyed header remembers window IDs and minimised state during client navigation. Full reload, logout and account changes discard that state. Drafts exist only in mounted composers. Closing or minimising a chat discards unsent text. Below 1024px the shortcut navigates to Messages. Below 768px the list and selected thread appear separately.

The existing communication endpoint checks the authenticated account before returning contact eligibility, seat metadata or inbox previews. The seat operation is for minimised tabs. Inbox preview text is opt-in for participant lists and never part of notification summaries. The pending cap uses the existing requestsPerDay setting in addition to the rolling 24-hour limit. Only active conversations can advance a read position. Foreground refresh intervals are 45 seconds for counts and minimised metadata, 15 seconds for lists, and 8 seconds for open threads when polling is enabled.

The browser test writes panel, dock, full, tablet, mobile, mobile-list and zoom screenshots in docs/screenshots/communication. The zoom case reproduces the effective CSS viewport of 1280 × 840 at 200%. Verify native browser zoom, screen readers and physical device keyboards separately before release. No migration, new delivery service, telemetry collection or release flag change is required.
