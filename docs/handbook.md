# Handbook

Technical source of truth for Janark. Product intent and roadmap: [product.md](./product.md). Durable decisions: [adr/](./adr/README.md).

> Facts below describe what ships **today**. Planned work lives in [product.md](./product.md) — do not treat Meilisearch, SeaweedFS-as-default, Postgres, Valkey, or workers as live unless an ADR and code say so.

---

## 1. Principles

1. **One API** — Web, Android, and iOS call the same `/api/*`.
2. **One source of truth** — Prisma / SQLite for civic data + auth; Mongo mirrors public feed ([ADR-0003](./adr/0003-dual-write-strategy.md)).
3. **Backend owns rules** — eligibility, rate limits, ownership, terms gates are server-side.
4. **Clients are thin** — no authoritative local civic DB.
5. **Native UIs stay native** — Compose and SwiftUI; no React Native this cut.
6. **Config over literals** — layout, copy, rules, and ads come from repo-root `config/`.

---

## 2. Topology & layout

```text
  Web / Android / iOS
           │  HTTPS · REST / JSON · /api/*
           ▼
  apps/web  (Next.js 16 + React 19 + TypeScript + Tailwind 4)
           │
     ┌─────┼──────────────────────────┐
     ▼     ▼                          ▼
  SQLite   Mongo (mirror)        Local uploads
  Prisma   FeedPost / Trend /    (SeaweedFS via
  SoT      Activity / …          STORAGE_PROVIDER)
```

| Path | Role |
|------|------|
| `apps/web` | Portal + API (`@janark/web`) |
| `apps/android` | Kotlin Compose thin client |
| `apps/ios` | SwiftUI thin client (iOS 17+) |
| `prisma/` | Schema + migrations (repo root) |
| `packages/` | Reserved for shared TS libs (M3+) |
| `config/` | Sys / rules / templates / schema / fallbacks · `config/ads/` · `config/maintainers.json` |
| `scripts/` | Validators (`validate:*`) |
| `docker/` | Entrypoint + compose assets |

| URL | Role |
|-----|------|
| `/` | Marketing landing — public launch **26 January 2027** |
| `/maintainers` | Public maintainer apply |
| `/unreleased` · `/unreleased/*` | Portal preview until launch |
| `/api/*` | Shared JSON API |
| `/ads.txt` | Ad sellers list (when configured) |

**Web chrome:** landing is `LandingPage` (config-driven). Portal shell: fixed header; left nav + scrollable center + right trends; rails do not scroll with the feed. Left rail **Rising voices** (`WhoToFollow`) shows up to `rules.portal.followSuggestions.maxPeople` profiles with popular-post carousels; **See more** opens `/unreleased/voices` (search + pagination).

---

## 3. Data plane

### SQLite (Prisma) — SoT

Civic entities, auth, engagement, flags, telemetry. Examples: issues, petitions (`PublicDemand`), reports, proposals/votes, notices, shares, memes, comments, flags, phone identity/OTP/sessions, follows, preferences, rate-limit buckets, visit sessions, interaction events.

### Mongo — mirror ([ADR-0003](./adr/0003-dual-write-strategy.md))

| Collection | Role |
|------------|------|
| `FeedPost` | Home feed cards (dual-write on create) |
| `Trend` | Hashtag / social trend bumps |
| `Activity` | Pulse / dashboard stream |
| `Discussion` | Discussion projection where used |

Creates: **Prisma first**, then best-effort `mirrorFeedCard`. Mirror failure must not undo SQLite. Helpers also exist to project feed cards from SQLite when Mongo is empty (`feed-from-sqlite.ts`). Author carousels (`popularPostsByAuthor` in `follow-posts.ts`) **dedupe by `publicId`** — mirror/rebuild can leave duplicate `FeedPost` docs.

### Object storage ([ADR-0001](./adr/0001-storage-provider.md))

`STORAGE_PROVIDER=local` (default) or `seaweedfs`. Public URLs stay `/uploads/...` via `/api/uploads/[filename]`.

### Not in this cut

- PostgreSQL (optional later if SQLite limits appear)
- Meilisearch ([ADR-0002](./adr/0002-search-index.md) — search today is `contains` / `$regex`)
- Queues / Redis / Valkey / BullMQ
- Offline Room / Core Data as SoT

---

## 4. Authentication

| Rule | Detail |
|------|--------|
| Browse | Free |
| Write | Phone OTP (post, vote, comment, sign, flag, upload, …) |
| Phone | Hash only (`PHONE_HASH_SALT`); never public |
| Public ID | `anonId` (`jn-xxxxxxxx`) |
| Session | httpOnly cookie `janark_sid` → `AuthSession` (token hashed at rest) |
| Secure cookie | Only when site URL is `https://` |

| Step | Endpoint |
|------|----------|
| Request OTP | `POST /api/auth/phone/request` |
| Verify | `POST /api/auth/phone/verify` → sets cookie |
| Soft refresh | `GET /api/auth/me` |
| Logout | `POST /api/auth/logout` |

**OTP and identity boundary.** A resend supersedes prior codes. The pending challenge becomes usable only after the SMS adapter accepts delivery. A phone has at most five incorrect attempts per challenge and a ten-minute expiry. Verification conditionally consumes the challenge, updates the existing public identity and replaces the previous active session in one SQL transaction. The server sets the HTTP-only cookie after commit. If the response is lost, check `GET /api/auth/me` and request another code if necessary.

Web, Android and iOS omit visitor identifiers on verification. Visit ingestion excludes previously account-linked sessions. No historical links were removed. Treat legacy telemetry as restricted until its retention and disclosure review. Run `npm run validate:auth` and `npm run validate:telemetry` on isolated fixtures without provider traffic.

Local development only: `EXPOSE_DEV_OTP=1` may return `devCode`. **Never** enable OTP echo in production — see [SECURITY.md](../SECURITY.md). SMS: Twilio and/or MSG91. Turnstile optional when keys are set; native UAs `Janark-Android/` / `Janark-iOS/` skip Turnstile.

`voterKey` on write bodies is bound from the session server-side — ignore client-supplied hashes for auth.

---

## 5. API

One public HTTP API under `apps/web/src/app/api/**`. Do not add a parallel civic backend for mobile.

| Area | Paths |
|------|--------|
| Auth | `/api/auth/phone/request`, `/verify`, `/me`, `/logout` |
| Maintainers | `POST /api/maintainers` |
| Feed | `/api/feed`, `/api/feed/[id]` |
| Issues | `/api/issues`, `/api/issues/[slug]` |
| Petitions | `/api/demands`, `/api/demands/[id]` |
| Reports | `/api/reports`, `/api/reports/[id]` |
| Votes | `/api/proposals`, `/api/votes/[id]`, `/api/votes/me` |
| Shares | `/api/shares`, `/api/shares/[id]` |
| Notices | `/api/notices`, `/api/notices/[id]` |
| Memes | `/api/memes`, `/api/memes/[id]` |
| Discussions | `/api/discussions` |
| Engage | `/api/engage`, `/api/comments`, `/api/comments/[id]` |
| Flags | `/api/flags` |
| Social | `/api/follow`, `/api/follow/suggestions`, `/api/profiles/[anonId]`, `/api/voices` |
| Discovery | `/api/hashtags`, `/api/explore`, `/api/dashboard` |
| Prefs / media | `/api/preferences`, `/api/upload`, `/api/uploads/[filename]` |
| Telemetry / share | `/api/telemetry/visit`, `/api/telemetry/interaction`, `/api/social/share` |

Writes: validate in route handlers → Prisma → best-effort Mongo mirror. Android `Dtos.kt` / iOS `Models.swift` track JSON; OpenAPI planned (M3). Prefer additive changes.

### Telemetry & product interactions

Two SQLite layers (never mirrored to Mongo; privacy rules in [SECURITY.md](../SECURITY.md)):

| Model | Role |
|-------|------|
| `VisitSession` / `VisitEvent` | Opaque visitor sessions + low-level signals (pageview, click, scroll, heartbeat, …) via `VisitTelemetry` → `POST /api/telemetry/visit` |
| `InteractionEvent` | Discrete product events (search, vote, follow, ads, auth, creates, …) |

| Capture | How |
|---------|-----|
| Server writes | `trackInteraction()` from `apps/web/src/lib/interactions.ts` (engage, follow, auth, prefs, upload, feedback, …); creates also emit `activity.*` via `recordActivity` |
| Client | `trackClientInteraction()` → `POST /api/telemetry/interaction` (header search, ad impression/click) |
| Feed filters | Sampled `search.query` / `explore.filter` on `GET /api/feed` when `q` / filters present |

Allowlisted event names, batch limits, and retention days: `config/rules.json` → `interactions` (fallbacks in `config/fallbacks.json`). Payload shape ref: `config/schema.json` → `apiPayloads.interactionEvent`. Validate with `npm run validate:telemetry`.

---

## 6. Configuration

Loader: `apps/web/src/lib/config` (`cfg`, `fill`). Ads runtime: `apps/web/src/config/ads`.

| File | Holds |
|------|--------|
| `sys.json` | Layout metrics, env key **names**, public links, paths, session/UA |
| `rules.json` | Feature flags, portal rails (`followSuggestions`, trending), feed thresholds, launch ISO date, **interactions** allowlist / limits |
| `templates.json` | Brand, landing, portal copy |
| `schema.json` | Config shape refs (incl. interaction payload) |
| `fallbacks.json` | Values only when a primary path is missing |
| `maintainers.json` | Maintainer apply form |
| `ads/*.json` | Providers, formats, placements, policy, copy |

**Procedure:** look up pillar → resolve env via named keys → on miss use fallbacks → edit JSON rather than inventing call-site literals. See `.cursor/rules/zero-hardcoding.mdc`.

---

## 7. Ads

**Default: off.** `NEXT_PUBLIC_ADS_ENABLED=true` plus publisher/slot IDs to serve live units.

| Placement | Where |
|-----------|--------|
| `sidebar` | Right rail (above Trending today) |
| `sidebar-below-trending` | Right rail (below trending hashtags) |
| `feed-middle` | Interleaved in feeds (interval choices in `policy.feedAdIntervalChoices`) |
| `post-bottom` | Detail pages |
| `home-top` / `feed-top` | Defined; disabled by default in placements |
| `mobile-bottom` | Defined; disabled by default |

Env: `NEXT_PUBLIC_ADSENSE_PUBLISHER_ID` (`ca-pub-…`), `NEXT_PUBLIC_ADSENSE_SLOT_*`, optional `ADS_TXT_LINES` (`pub-…` without `ca-`). Route: `/ads.txt`. Root layout emits `<meta name="google-adsense-account">` when a publisher id is set. Dev shows bordered placeholders when enabled; coming-soon `/` does not show ads. Middleware CSP allows AdSense hosts when monetization is used.

---

## 8. Local development

**Prerequisites:** Node.js 22+, Docker (Mongo), optional Android Studio / Xcode 15+.

Env at **repo root** `.env` (see `.env.example`). Prisma and `apps/web/next.config.ts` load it from there (`experimental.externalDir` for root `config/`).

```bash
cp .env.example .env
# DATABASE_URL, MONGODB_URI, PHONE_HASH_SALT (≥24); EXPOSE_DEV_OTP=1 for local OTP

npm run db:mongo
npm install
# Fresh local setup only. Stop if the file exists and use the upgrade runbook.
node -e "require('node:fs').writeFileSync('prisma/dev.db', '', {flag:'wx'})" &&
  DATABASE_URL=file:./prisma/dev.db ./node_modules/.bin/prisma migrate deploy
npm run dev:web                       # http://localhost:3000
```

| Script | Purpose |
|--------|---------|
| `dev` / `dev:web` | Next.js (this **is** the API) |
| `build` / `build:web` / `start` | Production build & start |
| `typecheck` / `lint` | Gates |
| `db:generate` / `db:migrate` / `db:push` / `db:setup` | Prisma |
| `db:seed` / `db:demo` / `db:clear` / `db:clear-rate-limits` | Data |
| `validate` | typecheck + smoke + features + telemetry + mobile + native |

HTTP validators need a running server (`BASE_URL`, default `http://localhost:3000`).

For existing databases, follow the [SQLite upgrade and recovery runbook](sqlite-upgrade.md) before deploying. Compose runs in production mode. Supply Twilio or MSG91 credentials and provision a compatible SQLite volume before startup. The container checks for schema drift and refuses an empty or incompatible database. For local OTP echo use `npm run dev:web` with `EXPOSE_DEV_OTP=1`.

```bash
# Only for a brand-new local volume. Refuse to overwrite any existing database.
docker compose build app
docker compose run --rm --no-deps --entrypoint sh app -ec '
  set -C
  : > /data/janark.db  # refuse to truncate an existing file
  ./node_modules/.bin/prisma migrate deploy
'
docker compose up -d   # local HTTP verification only
# Public HTTPS: terminate TLS at the edge; set NEXT_PUBLIC_SITE_URL=https://janark.org
# (no ALLOW_HTTP_SITE_URL) and rebuild so Next public env + ads bake in.
```

Production hosting checklist: [SECURITY.md](../SECURITY.md).

---

## 9. Mobile

Thin clients against `/api/*`. Platform open steps: [Android README](../apps/android/README.md) · [iOS README](../apps/ios/README.md).

| | Android | iOS |
|--|---------|-----|
| UI | Jetpack Compose | SwiftUI (iOS 17+) |
| Session | OkHttp cookie jar | `HTTPCookieStorage` |
| Default API | Emulator `http://10.0.2.2:3000` | Simulator `http://127.0.0.1:3000` |

**Parity:** home feed, issues / petitions / reports / votes / shares / memes / notices, create (+ terms), engage, follow, profile, preferences, about, terms, OTP. Thin clients also expose `GET /api/voices` (Android `voices` / iOS `voices`); Rising voices UI remains web-first this cut.

**Rules:** cookie auth after OTP; always send `Origin` / `Referer` matching API base (emulator → localhost for allowlist); no invented endpoints; upload then attach URL; UA `Janark-Android/…` / `Janark-iOS/…`.

## Durable civic writes and feed recovery

Apply the [SQLite upgrade runbook](sqlite-upgrade.md) through `20261229100000_durable_projections` before switching application code. The migration adds receipts, pending events and report topic metadata. Existing reports keep their IDs. Unknown historical tags remain unavailable from SQLite.

Report creation and proposal voting require a stable `Idempotency-Key` header or `requestId` string in JSON (16–100 letters, digits, hyphens or underscores). Issue one UUID per logical submission. Reuse it after an uncertain response. A changed payload under the same scoped key returns 409. A replay returns the same resource identity with current state, not a frozen response. Deleted reports return 410. Clients without request IDs must update. Petition support uses the existing demand/account uniqueness constraint. Report reaction toggles are still toggles, so do not automatically retry them.

SQL commits the action and pending event together. An after-response callback attempts delivery. Set `JANARK_PROJECTION_WORKER=1` on a persistent Next.js process for retries during idle periods (enabled in Compose). Configure an explicit persistent Mongo URI. A configured outage must never switch delivery to a throwaway database.

From the repository root with installed dependencies, generated Prisma client and the intended database settings, operators can run:

~~~sh
NODE_ENV=production npm run projections:drain
NODE_ENV=production npm run projections:drain -- --refresh report REPORT_ROW_ID
~~~

The second command queues one feed repair for an existing report, petition or proposal using the SQL row ID. Refreshes preserve existing mirror-only fields and cannot recover lost Mongo-only history. Both commands process up to 100 jobs, including earlier pending work. They write to the configured stores. Rehearse in isolation first.

Monitor the pending count and oldest creation time. A delivery failure or oldest pending age over 60 seconds makes the command exit nonzero. Delivery is ordered globally to protect trend increments. A failing head blocks later work. Check connectivity, conflicting mirror IDs, disk space and schema first. Repair the cause and run the drain again. Retry delay doubles to 60 seconds. A crashed claim expires after 60 seconds. Never skip jobs, reset sequence IDs or discard receipts to clear an alert. Keep SQLite and Mongo backups coordinated.

The feed may return `degraded: true` with recent SQL-backed records and chronological sorting. It omits Mongo-only discussions and cannot guarantee complete search coverage. Unsupported tag, hot-only and discussion filters return 503 during outages.

Run `npm run validate:projections` with a local MongoDB test binary available to mongodb-memory-server. It uses isolated stores and tests rollback, outage, concurrent drains, lost acknowledgments, targeted repair and deletion. The integration suite is separate from static native checks.

## Petition consent and receipt contract

The [consent migration](../prisma/migrations/20261229110000_petition_consent/migration.sql) requires SQLite triggers. Run the [upgrade checks](sqlite-upgrade.md) before enabling petition writes. Coordinate web, Android and iOS releases. Older builds can read petitions but must update to sign.

1. Read `GET /api/demands/{id}`. Show the exact title, body, ask, recipient and scope. Keep the opaque `demand.versionId` with the displayed record. Do not fetch a newer ID silently at submission time.
2. Send that `versionId` with the existing signing fields. Missing versions return 428. A changed version returns 409 with `PETITION_CHANGED`. Require a fresh review and explicit confirmation. Closed petitions refuse new support.
3. A successful write or duplicate returns `receipt` with `signedAt`, `wording` and `versionId`. The authenticated detail endpoint recovers the same private receipt after a lost response. Guests and other accounts do not receive this signer's receipt. No name, postal code, raw phone or internal actor key belongs in a receipt.
4. `supportCount` is the total number of stored support records. `currentVersionSupportCount` excludes `historicalSupportCount`. A historical receipt has `wording: "unknown"` and a null version ID. Never describe it as consent to the current text. Existing signers cannot renew or transfer consent in this release.

Before any signatures, editing creates an immutable snapshot in the same SQL transaction and queues a feed refresh. After the first signature the material fields and deletion are locked. The snapshot preserves referenced media paths, not archived file bytes. Keep mutable evidence out of the consent claim until versioned media is available.

## Capability controls

The [manifest](../config/policy/features.v1.json) is a build input. The development profile permits existing local workflows. Never expose a development server as the production pilot. All switches in the checked-in production profile are off. Every environment other than development uses that profile.

Read `GET /api/capabilities` on each instance. The response contains `schemaVersion`, `policyVersion` and `features`. A true value permits the handler to continue normal checks. It does not grant access. A paused mutation returns HTTP 503 with `code` set to `FEATURE_DISABLED` and a `capability` key. Keep drafts intact and avoid automated retries while paused. Disabled upload delivery returns 404.

| Switch | Effect |
|---|---|
| `publicWrites` | Master for reports, changes, petitions, proposals, voting, reactions, comments, publishing, follows, forms, preferences, telemetry and uploads |
| `auth`, `flags` | Independent phone authentication and safety intake. Flags require an authenticated session. Logout remains accessible. |
| `reports`, `reportChanges` | Creation and owner changes respectively. Changes require reports. Report reactions use `reactions`. |
| `media`, `uploads`, `mediaDelivery` | Master for new media fields, upload and delivery. Upload requires public writes. Existing delivery can be stopped independently. |
| `telemetry` | Controls visit and interaction ingestion and server interaction recording. Phone verification does not link visits |

**Emergency restriction.** Set `JANARK_DISABLE_FEATURES=reports,media` or another comma-separated list of exact switch names. Restart or recreate affected services with the new environment, then verify the effective response and direct route behavior on every instance. An unknown name or malformed profile denies every switch. The override cannot enable anything. Remove it only after review and repeat the verification. A restart-based change is not an instant distributed kill switch.

**Release change.** Record the approver, scope, old and new policy versions and rollback build. Change the production profile only after the corresponding release gate passes. Build a new candidate and test with disposable services. Keep `npm run validate:capabilities` aligned with the approved profile when changing the all-off production baseline. Confirm legacy clients receive denials before effects. Do not rely on these checks alone for historic media withdrawal, CDN invalidation, moderation or session revocation.

## Web draft and report recovery

Report, petition, vote, issue and share drafts use tab-scoped session storage after the browser checks `/api/auth/me`. Successful same-tab OTP transfers only the active guest draft when the account has no saved draft in that tab. Account changes and logout clear local draft state. Old shared browser keys have no trustworthy owner. They are ignored and can be explicitly removed in Settings. Closing the tab can discard its draft and pending request key.

The web report composer persists its request key before publishing. On reload it sends `GET /api/reports` with the original `Idempotency-Key` header and the authenticated cookie. A matching report creation receipt returns only `reportId`, `acceptedAt` and `removed`. A different account receives 404. An unavailable receipt service returns 503. Neither missing nor unavailable results prove a write failed. Retry with the original key. A recovered receipt blocks another submission until the citizen explicitly chooses a separate report.

Run `npm run validate:drafts` against a local web server with Playwright Chromium installed. The test intercepts API requests in an isolated browser context. Run `npm run validate:projections` separately to verify actual receipt ownership and deletion behavior in disposable services.

### Complaint intake and review

Keep the production `flags` switch off until the trust gate passes. Use the staffed external route while paused. Configure `JANARK_REVIEWER_IDS` on the server with approved internal PhoneIdentity IDs separated by commas. Empty denies all. Restart all replicas after changing access and confirm a removed reviewer receives 403. Public aliases and request headers cannot grant access.

With an authenticated reviewer session, use `GET /api/moderation/flags?priority=urgent` and repeat with `priority=routine`. Follow `next` as the URL-encoded `after` parameter until null. Both lists include historical records, oldest first. Dismissed cases remain in the list with their latest state and revision. Open `?id=<receipt-id>` only when necessary to read detail. Never paste details or session cookies into tickets or logs. Treat target IDs and explanations as untrusted text.

Doxxing, harassment and illegal content have a 15-minute triage target. Other categories have 12 hours. These are internal targets. The API does not notify staff or restrict content. On 503 retain the original receipt and retry. For immediate containment disable intake with `JANARK_DISABLE_FEATURES=flags`, restart and verify the external complaint route. Preserve existing evidence.

#### Reviewer actions

Rehearse `20261229130000_moderation_history` against a disposable copy after database preflight. Check prior complaint counts, both new tables, the four append-only triggers and a regenerated Prisma client. Production `moderation` is off by default. The independent switch controls case transitions. Allowlisted detail reads still require a successful access-log insert.

Send a same-origin `PATCH /api/moderation/flags` with the flag `id`, current integer `revision`, `action` and a short private `reason`. Omit the reason only for `claim`. Never include identity documents or contact details. Refresh on 409 and inspect history before acting again.

- Claim pending, released, escalated or reopened cases. Only the assignee can escalate, dismiss or release an active claim. After revoking an assignee across all replicas, another approved reviewer can release that claim with a reason.
- Dismissal closes the complaint. Reopening returns it for assignment. Neither action sends notifications or adjudicates appeals. Escalate urgent risks through the staffed channel.
- To stop decisions, add `moderation` to `JANARK_DISABLE_FEATURES` and restart replicas. Clear `JANARK_REVIEWER_IDS` to stop reviewer reads too. Preserve both history tables on rollback and keep intake paused if coverage is unavailable.

#### Comment restriction and restoration

Apply `20261229140000_comment_holds` after review history in staging and regenerate Prisma. Verify the CommentHold table and four triggers before enabling comments. Missing controls return 503 for comment routes and exclude comments from civic ranking. Existing comments begin without holds.

For a verified comment target, the assigned reviewer can submit `restrict` with a reason and current case revision. This covers the comment and all nested replies. Confirm the thread and direct engagement lookup no longer expose them. A reviewer can submit `restore` with a reason against the restricted case. Check overlapping cases before expecting visibility to return. Restoration removes only that case’s holds. Preserve review history and active holds during rollback. Keep discussion offline if an older build cannot enforce them.

This does not purge client caches or recalculate all counters. Keep production media delivery off. Track review deadlines manually until escalation and expiry handling are implemented.

#### Verify comment attachment withdrawal

Use disposable local files and a migrated staging database. Run `npm run validate:moderation`. In a staging browser, record a valid upload key from a nested reply. Check `/uploads/<key>`, `/api/uploads/<key>` and `/unreleased/uploads/<key>` before restriction, after restriction and after restoration. Expect 200, 404 and 200 respectively when no other hold exists. Confirm an unrelated key stays available, an overlapping hold keeps the shared key blocked and the Next image optimizer rejects citizen uploads. Test a file present at build time as well as a runtime upload. Do not put real complaint URLs into logs.

The delivery handler checks active comment holds before reading storage. A matching key is blocked everywhere Janark serves it, even if another comment shares it. Query strings, URL fragments and hostnames do not distinguish copies of a key. External hosts can still serve their own files. Only development permits previews on pre-review databases without review objects or recorded review migrations. Partial moderation schemas deny delivery. Disable `mediaDelivery` before rolling back to an older handler. Keep storage origins private and purge previously cached copies separately.

#### Profile link audit

Run `npm run audit:profiles -- /path/to/snapshot.db` from the repository root. The command opens SQLite read-only and emits counts. A nonzero failure count blocks promotion. Unattributed historical content and comments targeting MongoDB are listed separately. Check the latter against the matching MongoDB snapshot. Compare FeedPost and Discussion author keys against the same PhoneIdentity population. Never infer ownership from display names, similar text or location.

Rehearse `20261229150000_profile_links` and `20261229160000_civic_authors` in order after the comment hold migration. Regenerate the Prisma client and restart all instances. Run `npm run validate:feed` and `npm run validate:projections` with disposable stores. Check that a profile with no posts is valid, a missing profile returns 404, and a stale mirror cannot restore a broken link. Confirm an empty profile directory returns no suggestions. If a candidate fails, pause publishing, keep the new tables and historical IDs intact and reconcile disputed links against verified evidence before resuming.
