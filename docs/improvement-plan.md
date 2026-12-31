# Janark improvement plan

**Master roadmap · 31 December 2026 · Local changes on `dd92a9b` · Original audit `9435b86` · Pilot target 19 January 2027 · Public decision 26 January 2027**

[Full scope](#consolidated-scope-and-delivery-order) · [Reliability](#reliability-and-data-integrity) · [Web](#web-experience-and-regression-scope) · [Communities and Events](#communities-and-events) · [Discovery](#discovery-news-and-public-institutions) · [Communication](#mentions-civic-references-notifications-and-messaging) · [Funding](#support-donations-and-advertising) · [39 issues](#four-pass-issue-register) · [Additional gaps](#additional-findings-and-acceptance-gaps) · [QA](#consolidated-verification-and-handoff)

[January work](#remaining-work) · [Pilot blockers](#pilot-blockers-in-execution-order) · [Ticket status](#ticket-status) · [Deferred work](#deferred-work-and-release-conditions) · [Verification record](#verification-record) · [Sign-off](#gono-go-checklist)

## One-page release brief

**NO-GO for public writes and the technical pilot.** This is a release recommendation. The local R1 policy defaults production mutations to disabled except logout. Verify the deployed revision and effective switches before relying on that protection. No production, staffing or release evidence is attached. Protect existing users immediately if the preview is live. The minimum candidate is moderated browsing plus authenticated text reports and safety flags. Keep petitions, voting, media, comments, reactions, follows, other publishing and optional analytics off. If reports fail, offer only safe browsing with a staffed complaint channel. If public content cannot be supported, keep the information page only.

**Media and search cut line.** Preserve text participation if storage or search fails. Require proof that disabled upload paths cannot publish content. Consider cleaned images only after their own release review. Full-text search follows the SQL resolver and independent delivery work. See the [delivery plan](#media-and-search-delivery-plan).

**Establish on day 0.** The repository cannot establish whether `/unreleased` contains real people, phone records, signatures or ballots. Treat it as live until the operator checks deployment inventory and aggregate counts. No roster or available days are confirmed. Count no unassigned work as covered. India is the working scope from the [product brief](product.md), with territory and legal operator awaiting confirmation. Do not open registration before those decisions.

**Containment, 29 Dec–1 Jan.** Snapshot every store and restore one isolated copy. Stop destructive startup sync. Remove voter keys. Lock signed wording. Correct false signing receipts. Reject choices outside the ballot. Verify production OTP suppression. Each is independently tested below. Until fixed, suspend affected actions, including through old APIs.

| Window | Decision |
|---|---|
| 29 Dec–4 Jan | Prove restore and schema parity, then establish durable pending updates. Start privacy and moderation builds |
| 5–11 Jan | Prove report transaction, retry safety, identity and moderation. Only then admit optional transaction work |
| 12–18 Jan | Freeze pilot scope, test clients, rehearse root switch, load, failure and rollback |
| 19–25 Jan | Limited technical release only with coverage and green gates. Observe before expanding |
| 26 Jan | Separate announcement decision. Hold or reschedule if holiday cover or any global gate fails |

**Cut immediately on Week 2 slip.** Remove new ranking and Pulse work from the release branch, keep both flags false, defer petition and voting enablement, media, new languages, infrastructure changes and unfinished native releases. Keep containment fixes. No new revision or renewed-consent UI this cycle.

**Proposed go/no-go limits.** Under 1% server errors/timeouts per 15 minutes, zero wrong receipts, duplicate effects or private disclosures, oldest pending projection ≤60 seconds, urgent triage ≤15 minutes, routine triage ≤12 hours, rollback ≤15 minutes and isolated restore ≤60 minutes. Require three clean staging runs and named coverage. These are proposed thresholds, not measurements.

[Findings](#findings) · [Execution](#execution) · [Tickets](#engineering-tickets) · [Configuration](#configuration-contract) · [Authorization](#authorization-and-abuse) · [Compliance](#operator-and-counsel-review) · [P0](#launch-work) · [P1](#citizen-journeys) · [Media and search](#media-and-search-delivery-plan) · [P2](#civic-records-and-outcomes) · [Release](#verification-and-release) · [After launch](#after-launch) · [Decisions](#open-decisions)

## Consolidated scope and delivery order

**30 December 2026 · Decision register for the whole product.** Use this document to assign work and decide what can ship. The detailed January tickets, migration procedures, media and search milestones, acceptance tests and rollback instructions remain below. The identifiers in this section add the later work. Other documents and screenshots are supporting evidence. When an earlier proposal conflicts with this register, follow the most recent recorded decision here.

**Status key.** Local means implemented or observed on a development build. Verify means repeat on the identified release candidate and record evidence. Build means an engineering gap remains. Hold means a separate decision is required before exposure. A row may contain both working behavior and remaining work. Owners are accountable roles awaiting assignment. None of the dates below authorises deployment.

### Portfolio sequence

| Priority and timing | Decision and work to assign | Dependency and stop condition |
|---|---|---|
| P0 now · release lead | Record candidate SHA, reviewed working-tree changes, deployment inventory, named owners and deputies. Execute [pilot blockers](#pilot-blockers-in-execution-order) and OPS-1 to OPS-3 below. | No public writes until the applicable [checklist](#gono-go-checklist) passes. Do not include preview migrations or test grants. |
| P0 Week 1 · data, identity, trust | C1–C7 and D1–D3 in [execution order](#weekly-critical-path). Establish actual schema and history before consent or ballot backfills. Start identity isolation, provider checks and moderation coverage in parallel. | No destructive sync, clearing, fabricated history or demo data on real stores. Keep unproven actions off. |
| P0 Week 2 · API and clients | Prove the narrow text report → receipt → flag → review journey during dependency failure. Test direct calls and old clients. | A miss cuts both ranking and Pulse experiments immediately. Also defer new write surfaces, media, languages and unfinished clients. Never cut integrity work. |
| P0 Weeks 3–4 · QA and operations | Freeze scope, rerun QA-1 through QA-4 for included surfaces, prove rollback, then make separate pilot and public decisions. | Missing coverage, an unowned gate or failed rehearsal means hold. Restrict unavailable clients and operations on the server. |
| P1 first 30 days · core product | Stabilise, finish deferred P0, P1.1 and P1.7 first. Confirm P1.8 and P1.9 operating obligations. UI and data fixes below inherit P0 whenever they expose private data, corrupt evidence or block complaints. | D4, M1–M5 and search S1–S2 require dedicated capacity under the [existing schedule](#media-and-search-delivery-plan). |
| P2 next quarter · independently reviewed increments | Continue P1.2–P1.4, P2.1–P2.3 and the product workstreams below. Propose one limited cohort per ready module. Assess P1.5 and P1.6 separately. | Complete shared prerequisites first. Separate decisions for Communities, Events, their bridge, discovery publications and communication. No promise that all fit one quarter. |
| P3 evidence or approval triggered | Use [scale triggers](#after-launch) for infrastructure. Review COM-7 and FUND-2 separately. | No automatic expansion, payment collection, native release or external service purchase. |

Preview engineering can continue on synthetic data. For each row record owner, deputy, dependency, estimate, planned cohort, candidate and policy versions, test evidence, open defects, fallback and sign-off date. Reopen the row after a schema, policy or permission change. Do not transfer a local pass to a later build without rerunning the affected tests.

### Reliability and data integrity

| ID · owner · state | Remaining scope | Acceptance and fallback |
|---|---|---|
| OPS-1 · operations · verify | Inventory SQLite files, Mongo instances and volumes, recovery copies, uploads, indexes, caches, logs, backups and abandoned preview snapshots. Identify which are authoritative, derived or disposable. Record ownership, retention and approved disposal. Confirm one intended local launcher and isolate its cookies, ports, keys and temporary paths. | Prove reset and reseeding only on a fresh disposable target. Synthetic authors, posts, groups and events must resolve to each other. Verify shutdown cleanup and crash recovery. Never infer permission to erase shared disks or historical records from a previous test reset. |
| OPS-2 · API · local fix, verify recovery | The three startup outage errors now return controlled responses. Exercise Mongo unavailable at startup, mid-request, reconnect and recovery. Check Prisma client generation, stale selectors, missing or invalid topicTagsJson, empty JSON, 429 and corrupted responses on feed, profile and engagement routes. | No uncaught 500 or false success. Use authorised SQL results when complete enough, mark partial coverage, otherwise return a typed retryable failure. Keep authentication errors distinct. Replay once, compare counts and IDs, prove no duplicate or silently lost post. Hold affected actions if degraded behavior is unsafe. |
| OPS-3 · data and privacy · verify | Repeat [profile integrity](#profile-and-post-integrity) after import, moderation, account changes and restoration. Audit every public author, comment, profile, suggestion, carousel, reaction and engagement target. Reconcile SQL, Mongo, media and eventual search by canonical public ID. Preserve legitimate anonymous or institutional content under its actual attribution rules. | Follow every suggestion to a profile and each post back to its author. Quarantine ambiguous links for review. Never invent an owner, silently relink by display name or count missing discussions as zero. A transient failure must not flash a false missing-profile screen. |
| OPS-4 · API and data · build | Extend the visibility-aware resolver and D4 to comments, profiles, discovery, mentions, notification links, groups and events. Version edits and tombstones. Give each consumer independent retries, dead-letter inspection, lag alarms, idempotent repair and rebuild. | Reorder, duplicate and lose deliveries during a restriction and restore. No stale preview, search result, count, alert or attachment may reveal restricted data. Pause the failing consumer independently. |
| OPS-5 · platform · build | Compare production Next.js builds with the Turbopack preview. Resolve the recorded Webpack Mongo worker dependency failure and numeric-host rewrite loop. Verify canonical host, cookies, redirects, base path, HTTPS proxy and deep links. Recount and resolve or explicitly disposition the earlier 47 lint warnings. | Clean install, build, restart and direct navigation on the supported runtime. No hydration error, rewrite loop, stale Prisma client or accidental localhost grant. Keep unsupported hosts closed. |

### Web experience and regression scope

Preserve the three-column desktop shell and responsive alternatives, existing routes, login return paths, editorial type and navy, ivory and gold identity. The following are acceptance requirements for the current designs and remaining gaps. Verify each against real API shapes using synthetic records. Do not invent counts or controls.

| ID · web and design | Scope to finish or verify | Completion test |
|---|---|---|
| UX-1 · shell and brand | Check the wider central feed against the original 15–20% design target without squeezing controls. Keep the logo as Home, omit the redundant Discover/Home/Explore block and header wordmark, preserve direct Explore routes and compact abt. and t&c links. Check drawer, selected states, sticky filters, floating create action and logged-in header icons. | At normal zoom, 200% zoom and narrow widths, navigation, menus and safe areas never cover primary actions. Run [brand checks](#janarknlogo-rollout), including three-person main logo, transparent blue fallback artwork and RGBA favicon decoding. |
| UX-2 · feed and detail | Verify reports, petitions, votes, issues, discussions, notices, memes and community shares. Check author, place, time, type, title, media, tags, engagement and related records. Keep support, reaction, sharing, reporting and four eligible follow-up actions functional. | Compare list, detail, profile and shared URL for each type. Exercise missing media, long titles, deleted links, permission loss, empty results and slow data. Preserve context through login, Back and refresh. |
| UX-3 · profiles and Rising Voices | Verify default, changeable CartoonSet avatars, permitted assets and attribution, no circular frame, one bold anonymous ID next to the avatar, optional highlight controls, privacy copy, membership and the posts, followers, following and reactions strip. Verify activity tabs and category-specific empty states. | Check new and existing accounts, failed image loads and stale counts. Show three eligible voices where available, each with up to three genuinely ranked posts, consistent thumbnails or full-width text, compact side navigation, swipe and keyboard controls. Follow must work separately from post links and survive login. |
| UX-4 · discussion | Check compact composer, anonymous identity, GIF controls, terms acceptance, pending and sent states, counts, supported sorting, pagination, vote states, inline replies, connectors, report menu and moderation. | Exercise nested long replies at 320 px, interrupted posting, deleted parent, duplicate submit, loading and empty versus failed reads. Keep terms enforced server-side and never show unsupported sort or reply behavior. |
| UX-5 · discovery rail | Retain useful trending topics with accurate activity and post counts. Keep duplicate Contributors and Discover people blocks removed. Preserve the two compact right-rail preview placements subject to FUND-1. | Test long tags, no eligible data, collapsed rails and private pages. Display only verified indicators. No duplicate people module or ad layout shift. |

### Communities and Events

**Local baseline.** The Next.js preview includes independent directories, applications, reviews, membership, organiser workflows, registration, private saves, management, reporting, ownership transfer and optional event links. Development approval covers isolated work. Prior assessment requests for permission to begin that work are historical. No live migration or exposure approval follows from them.

| ID · owner | Remaining work and dependency | Acceptance and failure behavior |
|---|---|---|
| CE-1 · data and platform | Review development migrations 001 communities, 002 events, 003 participation, 004 custody and 005 communication against January. Reconcile Prisma and better-sqlite3 transaction boundaries, locks, busy retries, checksums, partial indexes, triggers, FK invariants and upgrade ledger. Identify optional-module dependencies in shared views and triggers before promotion. | Test January alone, each registry independently, both install orders where supported, bridge off/on, missing dependencies, interrupted upgrade, forward repair and timed restore. Never convert hashtags, shares or notices automatically. Preserve historical links, signatures and ballots. |
| CE-2 · API and clients | Replace broad workspace objects with typed per-command request, response and error schemas. Mine and join requests now use permission-filtered SQL keyset pages. Benchmark query plans and finish nested workspace pagination. Test old clients, expired policy, idempotent requests, interrupted OTP including hard reload and explicit post-login confirmation. | Generate or validate web, Kotlin and Swift fixtures. No duplicate join or registration, self-approval, cross-scope action or leaked queue identity. Maintain private exits while discovery is paused under applicable global controls. |
| CE-3 · community lead | Complete application and rejected membership appeals, conflict checks, organisation verification, evolving rules, role delegation, last-owner loss, platform custody, archive, deletion and legal hold. Distinguish join, follow and posting privileges. Support incomplete drafts safely. | Test open and approval-only joins, withdrawal, reapplication, suspension, expiring transfer, simultaneous decisions and owner departure. Require explicit acceptance and audited independent review. Freeze unsafe owner actions without losing evidence. |
| CE-4 · community and feed | Complete original posts, linked civic records, Mongo-only discussions and inline interactions. Verify member-only controls, local removal versus global restriction, joined-community feed, moderation and visibility-safe counts. Depends on OPS-4 and P0.6. | One source of truth across profile, group and feed. Removing a group link must preserve the underlying record. A global restriction must remove every derived view. Never publish a member list by implication. |
| EV-1 · events and trust | Complete independent organiser provenance, flexible drafts, online/hybrid venue data, accessibility, safety, purpose, demands, relevant authorities, sourced permission claims, advisories, linked records, outcomes and follow-up. Distinguish declarations, independent verification and official responses. | Review peaceful criticism, support and opposition consistently. Reject electoral promotion, threats and exposure of personal details. No implied government permission or Janark endorsement. Preserve correction history. |
| EV-2 · organiser and operations | Review material schedule, venue and organiser changes, postpone, cancel, expire, reconfirm and reopen. Complete reviewed updates, capacity races, wait or refusal behavior, withdrawal, reminder deduplication, time zones and reliable expiry beyond the local scheduler. | Two users compete for the last place, a reschedule invalidates stale confirmation and cancellation overrides reminders. Retain safety notices while new registration is paused. Never infer attendance from registration. |
| EV-3 · privacy and trust · hold | Support safe discovery and unrecorded attendance for open gatherings. Gate private saves, interest, updates and optional sensitive registration separately. Define minimal organiser access, short retention, purging of derived copies and review of legal holds. | Sensitive registration stays off pending independent privacy and security review. No public participant history, counts, directory, political inference, location tracking, biometrics or unrestricted exports. Prove exit, expiry and restoration cannot recreate deleted participation. |
| CE-5 · bridge and moderation | Verify two independent community approvals for one event, rejection, unlink, suspension and restoration. Complete reviewer rota, conflicts, appeals, abuse drills and audit of scoped authority. | Run all off, each module alone, both with bridge off and both with bridge on. Hidden groups cannot leak via events. Community managers gain no attendee access. Disable bridge without deleting events or membership. |

### Discovery, news and public institutions

| ID · owner | Remaining scope | Required proof |
|---|---|---|
| DISC-1 · geography and accessibility | Replace synthetic places with reviewed country, state, district, city, town and local hierarchy as applicable. Support multiple areas, aliases, regional scripts, manual location, coarse matching and no-location access. | Test ambiguous names, changed boundaries, travel and permission denial. Do not derive residence or political interests. Keep unverified local results explicitly unavailable. |
| DISC-2 · discovery | Reconcile the eight current community categories with proposed additions. Define event format separately from subject. Add reviewed covers only after media approval. Complete safe aggregate activity, recent ordering, date filters and a calendar representing the selected range beyond one loaded page. | Compare directory, calendar, search, detail and private lists across pagination and restrictions. Keep current ordering if P1.5 lacks approval. Label partial results. |
| DISC-3 · editorial · hold | Approve publishers, permitted use, exact origins, review owners and expiry window. Implement submission, independent review, attribution, source links, date and region metadata, duplicates, correction and retraction, private saves and reviewed civic links. The local registry has no approved articles. | Reject stale, unapproved and unsafe sources. A retraction must propagate to cards, saves, search and references. Keep a truthful empty state. No scraping, invented stories or external ingestion without approval. |
| DISC-4 · directory | Extend national service records with verified jurisdiction, official contacts, aliases, provenance, last review, correction routing and links to issues, reports and petitions. Separate institution identity from resource or channel. | Test overlapping service areas, changed contact, malicious links and expired review. Preserve existing feedback route. Never claim delivery to an authority merely because a citizen clicked a link. Direct filing requires a separate integration decision. |

### Mentions, civic references, notifications and messaging

**Local baseline.** Shared web editor, @ user and community lookup, # topics, ./ search, typed tokens, basic cards, Referenced in, bell, alerts, settings, direct threads, requests, blocking, mute, archive and scoped reports exist in the disposable preview. Same-origin session checks, a server-held temporary key and foreground polling protect this environment. Message contents are server-readable. Treat durable private messaging as a separate release decision.

| ID · owner · phase | Build or verify | Acceptance and fallback |
|---|---|---|
| COM-1 · editor and search · 1 | Audit create, edit, comment, nested reply, profile highlight where supported, group post, announcement, event, organiser update and private message fields. Finish shared validation on every publication path. Verify @ opt-out, aliases, collisions, # normalisation, multi-word ./ queries and singular/plural type filters. | Test mixed tokens, paste, selection replacement, undo/redo, IME, Indian scripts, URLs, email, literal code, mobile selection, Escape, focus and stale responses. Prove phone lookup, hidden sources, unsafe links and invalid targets fail safely. Keep plain text usable when suggestions are off. |
| COM-2 · resolver · 1–2 | Complete type-specific preview metadata and optional display controls for issues, reports, petitions, votes, discussions, notices, shares, memes, communities, events, institutions, resources and approved news. Recheck canonical public IDs, revisions, old aliases and permissions on every read. | Renames stay linked. Removed or restricted targets show safe unavailable text. No automatic signature, vote, registration, follow or membership. Batch authorised lookups, lazy-load previews, configure debounce, cap results and measure latency under load. No public caching of private suggestions. |
| COM-3 · data · 2 | Replace read-triggered reconciliation of up to 40 queued sources and newest-40 broad discussion reads with durable replay and audited historical import. Preserve revision and position, recompute after edits, prevent duplicate links and page beyond 25 backlink candidates. Depends on OPS-4. | Test edits with unchanged, removed and repeated targets, outage, crash and restore. One eligible source appears once. Revoke stale links and suppress duplicate alerts. Drafts and private messages never create public relationships. Quarantine ambiguous historical matches without sending retroactive alerts. |
| COM-4 · notifications · 2 and 4 | Complete the event matrix below, recipient authorisation, grouping, per-category controls, deep links, read-all consistency, unread reconciliation and reliable delivery. Replace the 500-row scan with exact permission-filtered counts and stable pagination. | Test more than 500 alerts, concurrent read and arrival, reordered retries, multiple tabs, offline resume, revocation, account switching and visibility changes. No unread badge, snippet or deep link may reveal blocked or restricted content. Pause affected delivery independently. |
| COM-5 · messaging and safety · 3 | Verify request eligibility modes, accept, decline, repeat contact limits, approved contacts, block and unblock, mute, archive, unread positions, retry and reporting. Define retention, account deletion, abuse evidence, legal holds, audited reviewer access, key storage, rotation, backup and recovery before persistent use. | Race retries and decisions. Reject unrelated readers, revoked sessions and blocked senders through direct API calls. Report review reveals only the authorised message. No private body, relationship, search or participant identifier in logs, public backlinks, analytics or unrelated alerts. Disable sending on key or authorisation failure. |
| COM-6 · platform and native · 4 | Extend preview OpenAPI to validated command-specific inputs, responses, errors and capability discovery. Align web, Android and iOS. Test 15-second foreground polling under load, reconnect with cursor catch-up, backoff, deduplication and immediate clearing of private UI when auth changes. | Capture measured freshness and resource use. Simulate missed events, background tab, offline mobile, expired policy and stale client. Do not introduce a new transport until measured need and approval. Revert to manual refresh when appropriate. |
| COM-7 · product and privacy · 5 · hold | Independently assess opt-in browser push, native push, group messaging, community management inboxes, organisation messaging, attachments and advanced relevance. | Each needs a separate flag, threat review, cost, retention, moderation and rollback test. Push requires subscription revocation, device reassignment and safe lock-screen copy. Attachments require M1–M4. None blocks the basic experience. |

#### Notification event matrix

| Family | Coverage to complete and test | Recipient rule |
|---|---|---|
| Mentions and citations | Posts, comments, replies, community posts, community mentions and references to each eligible civic type | Only eligible mentioned users, authorised community recipients or responsible authors. No mass alerts to voters, signers, members or attendees. |
| Social and civic | Comments, replies, reactions, followers, followed-record updates and sourced official responses | Respect settings, actor blocks, current visibility and opt-in. Suppress self-notifications and unchanged edits. |
| Communities | Application and join requests, decisions, announcements, role changes, moderation, transfer and expiry | Scope to applicant, affected member, eligible subscribers or authorised reviewer. Recheck after leave or suspension. |
| Events | Confirmation, decision, reminder, reschedule, cancellation, venue, reconfirmation and organiser update | Deliver only to eligible recipients over approved channels. Never infer attendance or expose sensitive associations in previews. |
| Direct messages | Request, acceptance and unread activity | Only the conversation participants. No third-party alert from a private reference. Respect mute, block and archive rules. |
| Account and platform | Security, account changes, moderation, appeal outcome, important announcement and required action | Separate essential notices from optional subscriptions. Restrict staff authority and record delivery without sensitive payloads. |

### Support, donations and advertising

**FUND-1 · web and product · verify.** Retain the two compact 80 px development ad placeholders in the desktop right rail where applicable. Preserve placement identifiers. Do not activate third-party ads, tracking, commercial sponsorship, paid ranking or sponsored civic material. The donation policy supersedes the sponsorship proposal. Keep the Support Janark page informational, highlight code, translations, accessibility work, volunteering and feedback, explain running costs and clearly warn that payments are closed. Verify mobile footer access, no duplicate prompts and no solicitation on reporting, voting, signing or private communication screens. Decide the future layout of any quiet support link before opening contributions. Do not silently replace the requested ad slots.

**FUND-2 · operator, finance and privacy · hold.** Before accepting any money complete all of the following.

- [ ] Name the legal recipient and two independent reviewers. Approve eligibility, source checks, reporting year, contribution limits, large gift disclosure threshold, refund window and contact, retention, grievance route and governance. Publish the rules before checkout. No tax benefit claim without verified registration.
- [ ] Start with identified domestic individuals and conflict-checked Indian companies or foundations. Hold foreign sources including Indians abroad for counsel. Refuse cash, unidentified, political, government, directly conflicted and conditional funding. Review unusual gifts and flag a donor over 25% of annual funding separately from the disclosure threshold.
- [ ] Approve a regulated hosted one-time UPI, card and bank flow. Isolate the finance ledger from civic profiles, anonymous IDs, login, location, telemetry, votes and other activity. No card storage, donor badges, priority, access to citizen data or editorial influence.
- [ ] Verify provider callbacks, reconcile one receipt per payment, handle retries, duplicate or mistaken refunds and prohibited gifts. Test cumulative annual threshold crossing, private-by-default names, optional disclosure consent and required publication of large donor name and amount with advance notice.
- [ ] Publish reconciled monthly totals, annual income and spending, funding disclosures, material conflicts and governance measures. Confirm complaint handling and deletion. Keep payments closed on any gap. Defer monthly gifts until simple cancellation exists.

### Four-pass issue register

The [original QA analysis](qa-preview-2026-12-29.md) and [local retest](issues.md) describe the same 39 defects. Each appears once below. QA prefixes distinguish them from release ticket numbers. Priority describes the original impact. **All rows have a local fix or accepted alternative. Release verification remains open.** QA-R2 also has an unresolved HTTP decision. Reopen a defect if the named check fails and record the failing build, client, fixture and response. Do not count later coverage gaps as additional confirmed defects.

For QA-H1 through QA-H7 inject JSON and blank 503 responses, malformed successful responses and 429 on refresh. Confirm interception. First load must offer recovery. On refresh retain prior results only with a stale notice. Restore service and retry in place. Only a successful empty response may produce an empty state.

| Priority | ID | Original failure | Required release retest |
|---|---|---|---|
| P0 | QA-V1 | Previous voter’s selection remains visible after account switch or logout | Switch A to B or guest in a second tab, then restore browser history and release a delayed A response. No prior choice, pending key, receipt or error survives. |
| P1 | QA-V2 | Empty success response falsely confirms a saved vote | Return {}, 204, missing replay flag or a timeout after commit. Keep the original key and confirm the requested choice against the current account before claiming success. |
| P1 | QA-V3 | Ballot outage appears as a review hold | Fail public ballot and personal status reads separately. Show retry, never infer a review hold and resume only with verified state. |
| P1 | QA-M3 | Delayed upload overwrites a newer media link | Hold upload or paste, change mode, then finish the old operation during publish. Only the latest valid selection can be used. |
| P1 | QA-M2 | Malformed replacement response removes the existing attachment | Replace a good file with an empty 200, 413, 401, 503 or aborted transfer. Keep the earlier attachment and title and allow retry. |
| P1 | QA-F1 | Meme Save draft button does nothing | Save a meme, reload, then reattach any unfinished file. Restore text and saved references without storing file bytes. |
| P1 | QA-F2 | Immediate reload loses the last edit in four composers | Edit a report, petition, vote and share immediately before reload or pagehide. Restore the last keystroke under the correct account. |
| P1 | QA-F3 | Draft storage failure gives no warning | Deny session storage during autosave and manual save. Keep text, announce failure and clear the warning only after persistence succeeds. |
| P1 | QA-H8 | Home shows results from the previous tab | Delay Petitions, select Reports, then release Petitions. Cards, active tab and URL must all remain on Reports. |
| P1 | QA-H9 | Older report search overwrites newer results | Delay a matching Reports query until after a newer no-match query. Retain the newer result and filter. |
| P1 | QA-H10 | Older petition search overwrites newer results | Repeat the out-of-order search on Petitions, including clearing the search before the older response arrives. |
| P1 | QA-H1 | Reports can stall or invite a duplicate submission during an outage | /reports → /api/reports. No indefinite spinner, duplicate-submission invitation or lost place filter. |
| P1 | QA-H2 | Petitions can stall or invite a duplicate submission during an outage | /petitions → /api/demands. Never invite a first petition during failure. Retain search and place on retry. |
| P1 | QA-H3 | Failed vote lookup appears as no open votes | /vote → /api/proposals. Never claim there are no open votes during failure. |
| P1 | QA-H4 | Failed profile search appears as no matching citizens | /voices → /api/voices. Preserve the submitted query and distinguish failure from zero matches. |
| P1 | QA-H5 | Discussions mix load failures with first-post prompts | /feed → /api/feed. Show one error without a conflicting first-discussion prompt. |
| P1 | QA-H6 | Home combines service errors with an empty feed | Home → /api/feed. Do not show a trending-empty message beside the load error. |
| P1 | QA-H7 | Memes expose raw response parsing errors | /memes → /api/memes. Present a recoverable message without raw JSON parser output. |
| P1 | QA-A1 | Keyboard focus escapes the home filter dialog | Open Filter at 390 px. Check initial focus, Tab and Shift+Tab wrap, Escape and focus return at normal and 200% zoom. |
| P2 | QA-A6 | Log in extends beyond a 320 px screen | At 320 px verify Log in and adjacent controls fit and remain operable before and after session hydration. |
| P2 | QA-A2 | Home tab controls have invalid semantics and missing arrow navigation | Check pressed category buttons with keyboard and screen reader. Keep Filter outside category selection semantics. |
| P2 | QA-A3 | Four filters have no accessible name | Verify accessible names for Reports type and level, Petitions level and Vote format before and after selection. |
| P2 | QA-A4 | Narrow screens hide filters and tabs beyond the initial view | At 320, 360 and 390 px keep Filter visible and bring the active category into view without page overflow. |
| P2 | QA-S3 | Share popup extends beyond mobile viewport and lacks expected menu semantics | Open each card’s Share popup at 320×740. Check viewport bounds, keyboard dismissal, announced expanded state and focus return. |
| P2 | QA-S1 | Clipboard denial closes the manual copy fallback | Deny clipboard writes on home. Keep the canonical URL available for manual selection and copy. |
| P2 | QA-S2 | Stories claims a link was copied after clipboard denial | Reject clipboard access for Stories. Announce failure accurately and check the real external-app handoff. |
| P2 | QA-M1 | Community shares lack a fallback for missing images | Force image 404s on community share detail pages. Render the branded fallback without broken image chrome or a layout jump. |
| P2 | QA-F4 | Composer rendering triggers hydration mismatches | Direct-load and reload all six creation routes with delayed authentication. Assert no hydration error or private-state flash. |
| P2 | QA-C1 | Failed comment reads appear as empty threads | Fail comments and engagement on report, petition and vote details. Show one retry state, preserving drafts and avoiding false zero counts. |
| P2 | QA-D2 | Guest vote pages request private vote status and receive HTTP 400 | Open multiple votes signed out. No personal vote-status request before verified login. |
| P2 | QA-D7 | Feed badges show global totals beside filtered results | Combine city, state, search and type filters. Suppress global badges and label displayed matches separately from total results. |
| P2 | QA-D1 | Reports omit City and Town level filters | Verify City and Town in the report level menu, URL and API, including a valid empty response. |
| P2 | QA-D6 | Searches with no matches imply that no content exists | On healthy Reports, Petitions and Votes searches distinguish no matches from an empty collection and provide Clear search. |
| P2 | QA-D5 | Voices displays impossible page numbers | Test page 9999, zero, negative, decimal and malformed Voices inputs. Use the normalised page for labels, rows and navigation. |
| P2 | QA-D3 | Feed accepts invalid limits inconsistently | Test feed limits 1 and 80 on ranked and SQLite paths. Return 400 for 81, zero, negatives, fractions and malformed values. |
| P2 | QA-D4 | Discussions heading describes a mixed feed | Verify mixed feed titles, actions and empty states through /feed and the Explore redirect. Preserve search query parameters. |
| P3 | QA-A5 | Nested article landmarks duplicate screen-reader navigation | Count one article landmark per post and check screen-reader navigation across embedded previews. |
| P3 | QA-R2 | Missing post page has duplicate main landmarks and HTTP 200 | Verify one main landmark, recovery link and noindex for unknown public IDs. Record the actual HTTP status separately under GAP-1. |
| P3 | QA-R1 | Direct share collection URL returns 404 | Open /share directly. Verify the collection redirect, individual deep links and /share/new without a redirect loop. |

### Additional findings and acceptance gaps

These items supplement QA-1 to QA-4. Priorities below are proposed for planning. A pending test is not evidence of a current failure.

| ID · priority · owner | Evidence and remaining decision | Exit test |
|---|---|---|
| GAP-1 · P3 · web and operations | The missing-public-ID page still streamed HTTP 200 in the recorded local production build despite noindex. Decide whether the edge, crawler and monitoring contract requires a true 404. | Check GET and HEAD at origin and through the staging proxy. Distinguish unknown IDs from unavailable storage, verify cache behavior and ensure an outage cannot poison a valid link. Record the approved behavior or fix before closing QA-R2. |
| GAP-2 · P2 · platform | The earlier build flagged middleware migration and broad output tracing around local object storage. Track separately from the 47 lint warnings and the later Webpack failure in OPS-5. | Inspect the deployment artifact for excess files, local uploads and secrets. Verify rewrites, auth, CSP and protected media after any middleware change. Escalate data exposure to P0. |
| GAP-3 · P1 · performance and API | The original 24-post sample did not establish scale. Prepare 1,000 synthetic posts, long reply trees, tied sort keys, hidden records and multiple pages in disposable stores. | Compare cold and warm navigation, request counts, latency percentiles and database load against the release budgets. Check cursor continuity, duplicates, missing records and stale counts under concurrent posting, restriction and reconnect. |
| GAP-4 · P2 · discovery and privacy | Search and category history changed after QA. Queries can appear in URLs and browser history. Missing country fields require an explicit matching rule. | Verify /feed?q=rain, reload, Clear, category Back and Forward and Voices submit. Repeat conflicting state and city, case variants, unknown place, country, multiple scripts and missing geography. Do not silently infer country. Keep private queries out of public URLs and telemetry. |
| GAP-5 · P1 · mobile and accessibility | Simulated clipboard, upload and Chromium checks leave device behavior open. The 36 initial axe scans and eight targeted rescans do not cover the redesigned site. | Repeat with actual OS permissions, screen-reader status announcements, high contrast, rotation, large portrait images, size boundaries, backgrounding, late upload during publication and account change. Retry the 42 original route inputs at 320, 390 and 1440 px and include the new screens. |
| GAP-6 · P1 · publishing and identity | Follow-up navigation and draft choices require regression coverage after editor integration. | Restore a discussion with hashtags after reload in the same tab. Confirm only successful publication clears it. Interrupt verification and signature-status reads. Double submit, refresh, edit and remove each permitted format. Compare canonical author, route, receipt and visible counts on every surface. Preserve immutable evidence. |
| GAP-7 · P0 for participation exposure · API and trust | Community acceptance A01–A12 needs cross-scope testing beyond the two preview workflows. | Link one canonical petition or ballot in two groups. Act from both and verify one receipt and correct counts. Race cancellation against approval and last-owner removal. Check old slugs, caches, referrers, exports, accessibility labels and alerts for leaks after suspension. Reconcile poisoned jobs twice without starving January writes. |
| GAP-8 · P0 for event exposure · trust | Moderation consistency and evidence labels need independent review. | Compare matched peaceful pro-policy and anti-policy cases, a labour strike and a candidate fundraiser. Mass reporting alone cannot suspend. Check disputed permits, acknowledgement versus permission, expired advisories and unverified organisers. Race registration against cancellation and test ambiguous local times, offset changes and missed reminders. |
| GAP-9 · P0 before internal deployment · release | A local synthetic preview does not establish permission to expose an internal test environment. | Require separate approval, a private perimeter and enforced tester allowlist including guest simulation, isolated credentials, reviewed migrations, no external notifications or production analytics and a named escalation contact. Test denied access and feature reversal. |

**Deferred scope decisions.** Keep private groups, invitations, impact scoring, automated referrals, recurring schedules, waitlists, ticketing, event payments, automated source verification and digests outside the initial participation release. Review each independently. Do not use registration as an attendance record or build political profiles.

**How to rerun the original UI checks.** Stop the participation launcher first. Use the fictional fixture from `npm run dev:preview` at localhost port 3000. In a second terminal run the following from the repository root. Keep manual assertions for cases outside script coverage. Stop this preview before returning to port 3320.

```sh
for suite in navigation vote-ui recovery layout races media comment-ui
do
  node "scripts/validate-preview-$suite.mjs" || exit 1
done
```

### Participation and publishing follow-up · 30 December

- **CE-2 / GAP-7.** Following applies before SQL pagination. Private cursors bind the account, view, scope and filter. Old preview cursors expire and require starting again at page one. Pending requests continue past a removed boundary row and recheck reviewer authority. New owners receive moderator privileges on acceptance. The previous owner loses queue access. Competing approval and cancellation commit one decision.
- **CE-4 / GAP-7.** The integrated workflow linked a real synthetic ballot into two groups and retried one vote through both links. The second response indicated replay, both totals stayed at one and neither response exposed the personal choice or voter key. Cross-group hiding was denied. Hiding a notice link in one group preserved the other and the original notice.
- **EV-2 / GAP-8.** Registration and personal lists check organiser attribution. Withdrawal remains possible after an attribution mismatch. Expired holds no longer occupy admission capacity. Closed events return an empty organiser queue. Still exercise simultaneous event cancellation and registration, retention and independent moderation consistency.
- **GAP-6.** Discussion creation rejects missing and ambiguous parents. Composer drafts require a recognisable success response before clearing. The route test covered invalid parents, a valid public discussion and a linked reply. Cross-store interruption and idempotent publication for every format remain open.
- **Evidence.** 43 Node tests and two integrated preview workflows passed with no skips on disposable stores. Web typecheck and scoped ESLint passed. The initial cancelled-event queue regression was corrected and retested. These results do not open production or internal deployment.

### Blocker and high-priority evidence · 30 December

- **QA-V1 and all 18 high items.** Seven local browser suites passed 48 cases across the original fixtures. Session-specific rendering now waits for hydration. The account menu test verifies the actual profile destination. A separate Chromium run with two synthetic server sessions in the same browser checked a ballot replay, logout, account change and reload. Run `PARTICIPATION_PORT=3320 node --test post-launch/vote-session.test.mjs` only on a fresh disposable preview. It creates a test proposal and ballot.
- **OPS-2.** With Mongo deliberately offline, seven HTTP checks in one test passed. The feed reported a limited SQL view. Discussions, dashboard and dashboard statistics returned non-cacheable 503 responses. Anonymous feed and discussion creation and feed boosts returned 401. Pulse recovered from blank and malformed responses. On the offline launcher run `JANARK_TEST_MONGO_OFFLINE=1 PARTICIPATION_PORT=3320 node --test post-launch/offline.test.mjs`. Still test mid-write loss, reconnection and replay under load. A controlled 503 means the feature is unavailable.
- **GAP-3 partial.** The isolated feed fixture read 80 stable results twice from 1,000 reports with tied timestamps. The two SQL fallback calls took 5 and 3 ms locally. This does not measure HTTP latency, long threads, concurrent requests or pagination under mutation.
- **Additional checks.** Migration 7, capability 2, auth 1, moderation 1, containment 6 and feed 1 passed. Post-launch Node tests passed 38, seeded fixture tests 2 and communication browser test 1. Web typecheck and scoped lint passed. These local runs do not satisfy staging, staffing, independent review, external providers, device accessibility or operational gates. GAP-5 through GAP-9 remain open for full acceptance.

### Consolidated verification and handoff

**Recorded local evidence, 30 December.** The issue register records 39 locally addressed web findings, comprising 1 P0, 18 P1, 17 P2 and 3 P3. The later communication run reported 38 Node tests, two seed checks and one Chromium communication workflow passing. Earlier participation runs passed two workflows and discovery covered 36 page and width combinations. These runs overlap and used different snapshots. Do not add them into a unique coverage count. Normal smoke initially skipped four empty detail lists, then exercised all 50 after feature fixtures. Features passed 50/50, mobile 30 checks and native source checks 139/139. The subsequent outage run below covers startup failure. Native device parity remains open.

| Test owner | Required rerun before closing the affected scope |
|---|---|
| QA-1 · identity and transactions | Repeat the shared-device P0 account switch with genuine staging sessions, multiple tabs, logout, back-forward cache, OTP expiry, app restart and revoked credentials. Check votes, drafts, files, attachments, receipts, inbox and pending work. Inject lost responses, stale votes, replay conflicts and provider failures. |
| QA-2 · web recovery | Repeat all 18 high-priority cases covering uncertain votes, attachment races, missing media, draft persistence and quota, seven list surfaces, stale queries and modal focus. Exercise blank 503, malformed 200, 429 and slow responses. Verify explicit stale states, preserved input, valid counts and retry without duplicate effects. |
| QA-3 · design and accessibility | Retest the 17 medium and three low issues. Include filter names, tabs, focus containment and return, long usernames, truncation, badges, URL state, page and limit bounds, no matches, denied clipboard, share links, guest vote privacy, comments, hydration, landmarks, missing-page status and no indexing. Verify 320–1920 CSS px, tablet, 200% zoom, dark and translated themes, keyboard, touch, reduced motion, VoiceOver and TalkBack. |
| QA-4 · platform and operations | Run clean release builds, physical Android and iOS devices, upgrade and old-client fixtures, deep links, low bandwidth, provider sandbox, load, offline stores, expiry, restoration, moderation and cross-store privacy checks. Review error budgets, cost alerts, role coverage, rollback time and evidence before each exposure decision. |

**Reproduction order.** Record commit, dependency versions, fixture version, flags, environment, date, owner, counts, skips and failures. Use a single disposable local instance at a time. Stop each launcher before the next run. Never weaken OTP limits or reuse production sessions. Run the [January checks](#automated-checks) independently.

1. Run `node --test post-launch/tests/*.test.mjs` and the brand check. Inspect the preview contracts with the export commands below. Compare against versioned client fixtures as they become available.
2. Start `PARTICIPATION_PORT=3320 node post-launch/dev.mjs --seed`. After fixture readiness, run `PARTICIPATION_PORT=3320 node --test post-launch/seed-preview.test.mjs`, then `PARTICIPATION_PORT=3320 node post-launch/discovery-check.mjs` before adding posts. Use a fresh seeded launch for `PARTICIPATION_PORT=3320 node --test post-launch/communication.test.mjs`.
3. Start a fresh unseeded launcher with `PARTICIPATION_PORT=3320 node post-launch/dev.mjs` for `PARTICIPATION_PORT=3320 node --test post-launch/preview.test.mjs`. After stopping it, use `JANARK_TEST_MONGO_OFFLINE=1 PARTICIPATION_PORT=3320 node post-launch/dev.mjs` for outage checks. Record these results separately from healthy runs. Run smoke against the intended preview using `BASE_URL=http://localhost:3320 npm run validate:smoke`. Explicitly count empty-list skips and rerun with eligible synthetic fixtures.
4. Store redacted evidence for every enabled module, including migration dry run, direct denied calls, screenshots, performance, accessibility, unresolved defects and named approval. A failing optional module stays disabled. A shared privacy, integrity or safety failure blocks the whole affected release.

**Outstanding decisions in addition to the [operator list](#open-decisions).** Assign the participation and communications data owners, approve permitted source and location registries, agree sensitive event retention and emergency exits, appoint editorial and appeal reviewers, choose supported client versions, decide which experiments merit a cohort and resolve funding disclosures. Keep each undecided capability closed. Preserve all existing public IDs, URLs, historical evidence and unknown consent markers throughout.

**Contract exports.** From the repository root with Node 24, run each command independently. Both print an OpenAPI 3.1 document. Successful export establishes that the modules load. Schema conformance and generated client compatibility require separate tests.

```sh
node --input-type=module -e "import { contract } from './apps/web/src/lib/participation/contract.mjs'; console.log(JSON.stringify(contract,null,2))"
node post-launch/communication/openapi.mjs
```

## Remaining work

**January gate review · 30 December.** No P0 module has complete release evidence. The two optional write paths, petitions and ballots, have substantial local coverage. Neither should consume the capacity needed for the minimum pilot. The immediate work is to contain exposed routes, recover a verified database, protect identity and make reports and complaints safe end to end. A working feed alone cannot demonstrate any of those gates.

The original 29 December audit covered the local tree on top of `9435b86`. At inspection 57 tracked files differed and 29 files were untracked, including this plan, migrations and tests. A checkout of the baseline will miss those changes. Review the intended file list, exclude databases, uploads and secrets, record a candidate revision and repeat the checks from a clean checkout before handoff. Production state is unknown.

### Pilot blockers in execution order

Start the data, identity and trust work together once owners are assigned. The rows below order release decisions. Do not wait for a schema repair to start moderation staffing, capability enforcement or SMS approval.

| Order / accountable role | What still blocks release | Evidence needed to exit | If it fails |
|---|---|---|---|
| 1 · Release + API · R1 | The first central policy covers current API writes. Verify aliases, provider paths and old builds in staging. Deny unapproved writes on the server, including media URLs on otherwise permitted text routes. Keep a staffed safety channel available independently. | For each route record actor, capability, expected response and affected stores. Exercise direct API requests and old clients with each switch off. Prove zero writes, queue jobs and uploaded objects. Test emergency disablement and reversal. | Keep the information page only if safe browsing cannot be isolated. |
| 2 · Data · C1–C2, D1–D3 | The empty local file passed after repair on 31 December. Check the intended deployment independently. Establish the actual deployment inventory and prove backups of SQL, Mongo and media independently. Resolve history only after reviewing DDL, checksums, failure logs and backfill evidence. | Two starts on a disposable restored candidate, a refused incompatible start, current preflight, zero Prisma drift, preserved IDs and private evidence, timed restore and reconciliation of writes since backup. | Freeze deployment. Keep dependent writes paused. |
| 3 · Identity · C7, P0.5 | Local OTP and telemetry isolation tests pass. The web draft fixture covers two tabs. Cross-device revocation, native draft isolation and legacy data review remain open. Verify provider approval, spending limits and data boundaries. | One session from simultaneous OTP verification. Account A → logout → B on the same device reveals no A draft, receipt, choice, file or pending request. Exercise denied, expired, resent and failed SMS without secrets in logs. | No authentication or authenticated publishing. |
| 4 · Backend · P0.4 | Finish report retry recovery, complaint operations, SQL public-ID resolution and pending-event operations. | During Mongo outage publish one text report, lose the response, restart the client, recover its receipt, open its public URL and flag it twice. Prove one report and one complaint. Recover Mongo and reconcile every copy. | Disable submissions. Do not silently return an empty result or accept an untracked complaint. |
| 5 · Trust · P0.6 | Enforce visibility before rendering, including cached cards, direct URLs, attachments and read-only fallback. Provide triage, reviewer permissions, escalation, appeals and an audit trail. | Restrict the report from row 4 while projection is offline. Replay, rebuild, restore and reverse the decision. Check public, reporter, owner and reviewer views. Record response times and both shifts. | No public content without a staffed and tested response path. |
| 6 · Clients + operations · R2–R3 | Prove a reproducible build, authorized pilot cohort, operator notices, route reversal, paging and staffed recovery. | Complete the [release scenarios](#cross-client-release-scenarios), three clean runs against [numerical gates](#numerical-release-gates) and every applicable [sign-off](#gono-go-checklist). Document excluded clients and enforce the exclusion server-side. | Delay the pilot. Require a fresh 48-hour observation window before expansion. |

**Week 1 is still open.** A development restore and synthetic tests cover part of the data gate. No production inventory, approved baseline, assigned holiday coverage or production-like restart record is attached. The dates and person-days below remain planning assumptions. Re-estimate remaining work with named owners. Do not subtract whole tickets just because their happy paths pass.

### Ticket status

“Local” means code or tests were found in this tree. “Open” means the stated release proof is missing. Ticket prefixes below distinguish petition S1/S2 from search S1/S2. The [engineering tickets](#engineering-tickets) retain scope, dependencies and fallback details.

| Gate | Local evidence | Remaining engineering or verification |
|---|---|---|
| P0.1 · C1, D1 | [Read-only preflight](../scripts/sqlite-preflight.mjs) checks integrity, history and structural signatures separately. [Two isolated rehearsals](sqlite-upgrade.md#local-rehearsal--29-december-2026) preserved fields across 33 application tables. | Investigate the failed auth step and four missing records below. Inventory each actual environment. Compare schema SQL, triggers, backfills, stable links and row invariants, including Mongo-only records. A structural match cannot establish that a backfill ran. |
| P0.1 · C2, D2 | [Entrypoint](../docker/entrypoint.sh) requires an existing file, zero schema diff and current history. [Migration tests](../scripts/validate-migrations.mjs) cover clean, legacy, equivalent, interrupted and conflicting fixtures. | Build and start the actual container twice against isolated copies. Check Prisma CLI and client compatibility, mounted paths, backup freshness and refusal of unknown drift. Keep maintenance commands out of live deployment. |
| P0.1 / P0.4 · D3 | [Schema](../prisma/schema.prisma) has actor/operation/request uniqueness for WriteReceipt and ordered ProjectionJob IDs. [Write service](../apps/web/src/lib/civic-writes.ts) commits report and ballot work atomically. | The job index is non-unique and carries no entity revision. Define the logical event key, distinguish intentional replacements from duplicate enqueue, test repeated delivery and retain receipts through the retry window. |
| P0.2 · C4–C5, petition S1 | [Consent migration](../prisma/migrations/20261229110000_petition_consent/migration.sql) uses revision zero with null wording for unknown history. [Service](../apps/web/src/lib/petition-write.ts) locks signed wording and serializes decisions. | Verify every support reference on a reviewed restore, including differences between reported counts and rows. Record revision reasons, disclosure policy and whether closed records require additional retention controls. |
| P0.2 · petition S2 | Version-aware signing, owner closure, immutable receipts and closed-state retries exist. [Web owner controls](../apps/web/src/components/PetitionOwnControls.tsx) send the displayed revision. | Gate creation and deletion until durable. Test authenticated owner versus stranger, stale edit, lost closure response, legacy clients, signed deletion and signer-field allowlists across all endpoints. Complete native owner controls or explicitly exclude them. Keep revision after signing, withdrawal and delivery claims deferred. |
| P0.3 · C6, V1 | [Definitions](../apps/web/src/lib/ballot-definition.ts) and [SQL locks](../prisma/migrations/20261229120000_ballot_definition/migration.sql) preserve new polls. Verified phone, UTC bounds and server-side checks are present. | Review historical polls individually. Add scheduling to authoring screens, verify eligibility disclosures, pin supported policies and test unsupported versions. Choice values remain supported. Verify that old clients handle the mandatory definition ID and HTTP 428. |
| P0.3 · C3, V2 | [Tallies](../apps/web/src/lib/ballot.ts) exclude malformed choices and use participants for percentages. [Vote response](../apps/web/src/app/api/votes/%5Bid%5D/route.ts) omits the voter key. Replacement and replay have fixture coverage. | Concurrent replacements and replay passed locally. Verify replay after closure, reconcile cached totals, issue metrics, list ordering and global counts. Audit historical activity and logs. Validate native builds and public/private response fixtures. Live results on a retry can differ from the original response. |
| P0.4 · report path | [Report creation](../apps/web/src/app/api/reports/route.ts) accepts a request key and returns a report and replay marker. Duplicate payload conflicts and removed reports have distinct responses. | Private lookup by request key survives report deletion. Browser recovery is scoped to the current tab. Finish native process-restart recovery, version the canonical payload and test edits between commit and retry. Confirm retry behavior after secret rotation. |
| P0.4 · other writes | [Flags](../apps/web/src/app/api/flags/route.ts) use a unique reporter/target constraint. [Petition creation](../apps/web/src/app/api/demands/route.ts) and [proposal creation](../apps/web/src/app/api/proposals/route.ts) still call projection services directly after SQL. | Verify complaint retries on native clients and restrict historical activity records. Audit deletion, comments, reactions, shares and other publishing individually before enabling. |
| P0.4 · reads and replay | [Worker](../apps/web/src/lib/projection-worker.ts) retries and logs stalls when enabled. [Feed fallback](../apps/web/src/lib/feed-from-sqlite.ts) and [engagement reads](../apps/web/src/app/api/engage/route.ts) handle legacy fields and synthetic IDs. | Prove worker startup, alert delivery, stalled-job recovery and reconciliation. An oldest failed job can block later work. [Public links](../apps/web/src/app/p/%5BpublicId%5D/page.tsx) now resolve unique SQL sources first and reject conflicting ownership. Verify all routes with deployed caches and native clients. |
| P0.5 · C7 | [Production configuration](../apps/web/src/lib/security-env.ts) rejects development OTP overrides. [Verification](../apps/web/src/app/api/auth/phone/verify/route.ts) resolves identity and revokes previous sessions. | The [OTP transaction](../apps/web/src/lib/otp.ts) now serializes claims and session replacement. New telemetry omits account linkage. Web [draft and pending keys](../apps/web/src/components/CreateReportComposer.tsx) now use account-scoped tab storage. Review historical visitor links, stale device sessions, browser storage denial and logout network failures. Test provider failure and redaction. |
| P0.6 · trust and media | ContentFlag stores intake and supports [restricted review](../apps/web/src/app/api/moderation/flags/route.ts). [Upload](../apps/web/src/app/api/upload/route.ts), [key delivery](../apps/web/src/app/api/uploads/%5Bfilename%5D/route.ts) and preview components exist. | Comment holds reach local upload delivery. Verify deployed static routing, external embeds, storage origins and cache invalidation in a propagation drill. Test removal through caches and restore. A visible preview, sensitive blur or an unguessable key does not enforce access. |
| R1 · minimum contract | [Policy](../config/policy/features.v1.json), [resolver](../apps/web/src/lib/capabilities.ts) and [capability API](../apps/web/src/app/api/capabilities/route.ts) implemented locally. 39 guarded handlers, one logout exception. | Complete minimum supported client versions, cohort checks, policy audit history, OpenAPI and client-wide availability handling. Test deployment reversal, stale caches and legacy media paths. |
| R2–R3 · operations | [Release gates](#verification-and-release) and [operator questions](#open-decisions) are specified. | Attach owners, deputies, provider and counsel decisions, notices, production-like test evidence, monitoring, build IDs, rollback authority and signed pilot scope. No external approvals were verified. |

### Database decision record

**31 December local repair.** The development database contained seven migration records and zero rows across all 33 application tables. The failed auth step recorded a duplicate column. Physical schema matched reconciliation, checksums matched, and there were no application rows to backfill. On a private copy, resolved the five ledger entries and deployed the pending migrations. Preflight returned `migration-managed-current`, with no consent discrepancies or Prisma schema diff. Preserved the original at `data/repair-20261231/dev-before-reconciliation.db` locally and replaced only the unchanged, unused local file. Never apply this empty-database decision to populated stores. The deployed databases remain unverified.

The 29 December read-only check of `prisma/dev.db` returned **`review-history`**. The structure matches `20261229090000_reconcile_civic_schema`. The unfinished step is `20260721120000_auth_session_security` with a duplicate-column error in the prior rehearsal. Four matching ledger entries are absent for post media, petition signer fields, interaction events and civic reconciliation. No recorded checksum mismatch was reported.

Against the schema at that review, the missing tables were `BallotDefinition`, `PetitionVersion`, `ProjectionJob` and `WriteReceipt`. Changed tables are `CitizenReport`, `DemandSupport` and `PublicDemand`. Trigger or view definitions also differ. These are local observations only. The original twelve-table finding below refers to replaying the baseline migrations.

**Next data action for each deployed environment.** Follow the [restore runbook](sqlite-upgrade.md). Review the failed migration and each missing entry on a protected restore. Record proof for each object and backfill before deciding whether a baseline is permissible. Verify history, two deploys, stable public IDs, unknown consent markers and recovery of dependent services. Stop on ambiguity. Do not apply the fixture’s ledger edits to a real database. No source data or ledger was changed by this audit.

### Deferred work and release conditions

These items remain open for acceptance. Existing screens, provider adapters or experiments are starting points. Dates describe sequencing after a safe opening. Keep the minimum R1 contract, monitoring and disclosures required by the pilot on the critical path even if the rest of P1 slips.

| Workstream | What is left | First acceptable evidence |
|---|---|---|
| P1.1 · first month | Resume a draft through authentication, interruption and retry. Show pending, committed and failed states with an accessible receipt. | One completed journey per supported client with a lost response and no duplication. |
| P1.2 · following quarter | Relate duplicate reports to one issue with reversible merges, provenance and coarse location. | Merge, split and reopen while preserving links and restricted evidence. |
| P1.3 · following quarter | Add contribution labels, edit history, mute, block, appeal, discussion controls and follow preferences. | A blocked or restricted item stays out of every affected view and notification. |
| P1.4 · following quarter | Establish language review, low-bandwidth behavior, accessible forms and manual place entry. | Complete a task offline through retry, with location denied, large text and a screen reader. |
| P1.5 · separate approval | Existing [ranking](../apps/web/src/lib/trending.ts) still depends on candidate sets. The feed no longer supplies unreviewed flag counts. Version the policy, define explanations and evaluate coordinated reports and regional exposure. | Off by default, controlled comparison, moderation sign-off and rollback proof. |
| P1.6 · separate approval | [Live stats](../apps/web/src/lib/services.ts) count phone identities as citizens and combine vote rows and engagement. Separate accounts, validated ballots, reactions and evidenced outcomes. | Reconcile fixtures after duplicates, exclusions, removal and reopening. Publish definitions and freshness. |
| P1.7 · R1 subset now | Extend shared schemas, error handling, pagination and receipt fixtures to all endpoints. Generate or validate clients against OpenAPI. | Clean contract diff, runtime fixtures on oldest and current supported builds and documented compatibility period. |
| P1.8 · R2 subset now | Instrument SQL contention, worker backlog, SMS, storage and endpoint latency. Benchmark failure and recovery before new infrastructure. | Named alert recipients acknowledge a test page and reproduce the three-run baseline. |
| P1.9 · R3 subset now | Confirm operator and grievance details, retention schedule, transparency reporting, reviewer duties and appeal handoff. | Published notices match application behavior and a staffed appeal succeeds. |
| D4 · after core P0 | Separate delivery records and retry budgets per consumer. Estimate capacity before committing dates. | Stop each consumer independently. A stalled index or image processor cannot block feed delivery or removal. |
| M1–M2 · conditional | Obtain ADR and region approval, inventory legacy objects and references, add private storage, authenticated ownership and bounded upload completion. | A second account cannot read, claim or attach the object. Abandoned uploads expire. |
| M3–M5 · deferred | Validate decoded files, strip metadata, review redaction, restrict and purge derivatives, migrate verified copies and rehearse rollback. Treat video as a separate decision. | Pass [media acceptance](#media-and-search-acceptance-tests) before enabling either upload or public delivery. |
| Search S1–S2 · deferred | Finish the SQL resolver first. Then build a visibility-filtered index for issues, reports and petitions with alias cutover, removals and language tests. | Public IDs survive both outages. Rebuilt results match the allowed set and no restricted hints appear. |
| P2.1–P2.3 · days 31–90 | Link existing records, introduce reviewer-backed outcome transitions, then offer consented subscriptions and return visits. | One place and category complete a documented case including dispute, reopening and notification opt-out. |
| P3 · measured triggers only | Evaluate database, worker, caching, language and regional expansion against [scale triggers](#after-launch). | Record the breached metric, cheaper tuning attempted, owner, cost, recovery method and before/after results. |

### Verification record

The checks below ran on 29 December against the local candidate code. They do not test a deployed release. Re-run on the recorded candidate revision and retain sanitized outputs with the release record.

| Check | Observed result | Limit |
|---|---|---|
| `node_modules/.bin/tsc -p apps/web --noEmit --incremental false` | Passed | Web type checking only. No clean production build or full lint result in this audit. |
| `npm run validate:migrations` | 7 passed | Disposable SQLite fixtures. Includes failed auth history, interrupted DDL and repeated upgrade. |
| `npm run validate:containment` | 6 passed | Includes concurrent petition edits and closure, consent rollback, legacy receipts, ballot bounds and OTP configuration. Real SMS and cross-account sessions remain unproven. |
| `npm run validate:drafts` | Passed | Local Chromium with mocked APIs. Active guest handoff, same-tab reload, pending receipt, cross-tab account change and logout. No real SMS or native lifecycle coverage. |
| `npm run validate:auth` | Passed | Synthetic SMS, concurrent verification, resend, expiry, retry limit, replacement and injected failure. Real provider and device testing remain open. |
| `npm run validate:telemetry` | Passed | Isolated SQLite roundtrip, historical session separation and event-field checks. Legacy records still require review. |
| `npm run validate:capabilities` | 2 passed | Checks malformed policy, 39 paused handlers, direct delivery and 22 media field cases. Does not exercise the deployed proxy. |
| `npm run validate:feed` | 1 passed | Legacy and upgraded SQL reads, invalid tags, engagement, signature separation and Rising voices profiles during a Mongo outage. No CDN or storage outage simulation. |
| `npm run validate:projections` | 1 passed | Isolated SQL and temporary Mongo. Covers retries, failure, replay and deletion. No sustained traffic or whole-store restore. |
| `node --import tsx scripts/validate-native.ts` | 139 source checks passed | Checks source patterns and endpoint coverage. No compiled Android application or iOS UI execution. |
| [Swift fixture](../scripts/validate-ballot.swift) compiled with the iOS Models and DefaultCodable files | Passed | Model decoding including missing policy, closed states, invalid bounds and Unicode. No Xcode build or simulator run. |
| `node scripts/sqlite-preflight.mjs --explain prisma/dev.db` | **29 Dec · review-history, resolved locally 31 Dec** | Read-only development check. Repeat against a protected restore per environment. |

**Release-candidate evidence outstanding.** See the [30 December local results](#consolidated-verification-and-handoff) for subsequent preview checks. Repeat full lint and the production build on the signed revision. Remaining evidence includes signed artifacts, clean container boot, live-service smoke, feature, telemetry and mobile suites, authentication under concurrency, moderator drill, accessibility across clients, load, paging, disaster recovery and portal reversal. The aggregate `npm run validate` invokes write-capable scripts and omits projection integration, draft recovery and the Swift executable fixture. It also excludes the separate preview suites. Run it only against disposable isolated services. Add explicit jobs for the missing checks and retain evidence with the revision.

**Local media observation.** Earlier Chromium inspection found 12 feed attachments pointing to one-pixel test JPEGs. The UI labels such placeholders, the feature test now uses a visible PNG and expanding the feed exposed a full-size image. This verifies a rendering path only. Separate demo records from release data using verified provenance. Preserve originals while reviewing ownership and publication rights.

## Findings

**Historical baseline only.** The findings table and original P0 diagnoses describe the committed revision. The working tree has since added [migration reconciliation](sqlite-upgrade.md), [containment tests](../scripts/validate-containment.ts) and [projection tests](../scripts/validate-projections.ts). Isolated tests passed for the migration chain, report retries, lost acknowledgments, targeted repair and feed fallback. This does not establish live schema parity, deployment readiness, a safe media pipeline or search availability. All production sign-offs remain open.

The two original review references resolve to `9435b86b478fdcca7efdf434ce970ccf6f3731e8`. One static inspection covers both. Paths prefixed `api/` and `lib/` below are under `apps/web/src/app/` and `apps/web/src/` respectively. Status applies to the claim in the first column. The original static review did not exercise deployments or client runtimes. For later results use the [verification record](#verification-record).

| Claim | Status at both references | Evidence |
|---|---|---|
| Startup accepts schema data loss | **Confirmed** | `docker/entrypoint.sh:19–21` |
| Twelve models lack CREATE TABLE definitions | **Confirmed** | `prisma/schema.prisma:182,250,262,432,449,476,500,506,548,591,604,621` compared with all ten committed migration SQL files through `20260924160000_interaction_events/migration.sql:2`. Names in P0.1. Actual deployed drift unknown |
| Signing can report success after an unrelated failure and owners can change signed content | **Confirmed** | `api/demands/[id]/route.ts:115–168,194–221`. Separate writes, broad catch and unrestricted material update after ownership check |
| Vote accepts arbitrary non-null choices and returns the persisted voter key | **Confirmed** | `api/votes/[id]/route.ts:53–80,103–110`, `lib/anti-bot.ts:249–256`, `prisma/schema.prisma:66–74`. Activity also receives choice |
| Current native cast responses require that key | **Not reproduced** | Android `data/net/Dtos.kt:334–339` and iOS `Janark/Data/Net/Models.swift:395–400` use ok, liveVotes, results and error. Test shipped binaries separately |
| Checklist percentages use selections, not participants | **Confirmed** | `lib/services.ts:413–445`, `apps/web/src/components/VoteForm.tsx:219–245`. Check the separate issue aggregation at `lib/services.ts:194–201` too |
| Mongo connection failure reaches SQL fallback | **Not reproduced** | `api/feed/route.ts:177–196,400–413` returns 503 before fallback. Vote SQL precedes Mongo at `api/votes/[id]/route.ts:76–103` |
| Verification can link browsing and revokes earlier sessions | **Confirmed** | `api/auth/phone/verify/route.ts:151–183` and `prisma/schema.prisma:591–601`. OTP read and consume are separate at lines 48–56 and 100–110 of the route |
| Production mode alone excludes development OTP | **Not reproduced** | `lib/security-env.ts:94–99` and `api/auth/phone/request/route.ts:64–72,113` allow a demo combination. Actual runtime settings unknown |
| Report drafts use a shared browser key | **Confirmed** | `apps/web/src/components/CreateReportComposer.tsx:32,68` and `useCreateDraft.ts:14–38` in that directory |
| Raw flag counts influence ranking and maxima depend on candidates | **Confirmed** | `api/feed/route.ts:139–143` and `lib/trending.ts:264,297–344`. Account count is labeled citizens at `lib/services.ts:110,123` |
| Native script establishes runtime parity | **Not reproduced** | `scripts/validate-native.ts:1–6` declares static checks only |
| Checklist truncated, tail absent or local editor links present | **Not reproduced** | Input working copy `docs/improvement-plan.md:363–401` contained both sections and relative links. The file was untracked at the original review and is now tracked |

## Execution

### Capacity and ownership

Estimates are proposed engineering person-days including implementation, tests and review. They are not staffing promises. A role is an assignment request. Record a named accountable person and deputy before accepting work. P0 rows include their child tickets and containment, so count each row once.

| Work | Accountable role | Days | Depends on | Gate | Fallback |
|---|---|---:|---|---|---|
| P0.1 | Data lead | 4–7 | Store inventory | All upgrade paths converge | Freeze deploys |
| P0.2 | Petition lead | 4–7 | P0.1, pending table, identity | Immutable consent and receipts | Read-only petitions |
| P0.3 | Ballot lead | 4–7 | Same plus ballot definitions | Valid tallies and private responses | Polls off |
| P0.4 | Backend lead | 4–6 | P0.1 | Report idempotency, outbox and replay | Read-only |
| P0.5 | Identity lead | 3–5 | Operator and SMS provider | Privacy and session tests | No authentication or writes |
| P0.6 | Trust lead | 4–6 | Staffed queue and complaint route | Moderation drill, media disabled | Static landing only |
| R1 config and client contract | API lead | 2–4 | Approved rules | Config and compatibility fixtures | Disable unknown capabilities |
| R2 portal and release drills | Release lead | 3–5 | R1 and stable build | Cutover, load, restore and rollback pass | Keep current URLs and hold announcement |
| R3 operating readiness | Operator | 1–2 | Named reviewers and counsel | Notices, coverage, SMS confirmation | No public opening |

Original planning estimates, before implementation. P0 total **23–38 person-days**. Full candidate **29–49 days**. Reports-only candidate **23–37 days** including one day each for petition and vote containment instead of their full builds. If that allowance fails, keep those routes disabled and re-estimate. External legal review, provider lead time, store review and ongoing on-call shifts are separate. Estimate excludes building new media processing or consent renewal.

If the 29 December capacity review is missing, record each person’s remaining available days through 18 Jan and separately through 26 Jan, subtract leave, holiday, support, review commitments outside these estimates and incident cover. Sum by skill and week. Compare with 37 days for the minimum pilot or 49 for full scope and check the dependency chain fits. **Actual capacity and gap are unknown.** If unconfirmed or below the conservative estimate, plan static-only until a smaller release has a signed estimate. Additional people cannot bypass the database sequence.

### Days 0–3 containment

Each row is a separate patch or operational check. Estimates are included above. Work against disposable copies. Keep the corresponding route disabled until its full gate passes.

| ID and owner | Days | Dependency and action | Test or proof | Failure behavior |
|---|---:|---|---|---|
| C1 Data | 0.5–1 | Inventory SQLite, Mongo, replicas and media before any deploy. Back up each existing database and restore one isolated copy | Compare counts, public links and restricted records without logging values | Freeze changes until recoverable |
| C2 Release | 0.5 | C1. Remove startup schema mutation, check compatibility only | Start twice and compare schema. Incompatible copy refuses startup | Hold deploy, never restore destructive startup |
| C3 API | 0.25 | Allowlist vote response and omit choice from activity | Snapshot success, own receipt and public activity | Disable voting |
| C4 Petition | 0.5 | Serialize edit with signature existence check | Race edit against signing. No accepted signature can silently change meaning | Disable edits and signing until revision binding |
| C5 Petition | 0.5 | Return duplicate only for proven existing support | Inject insert and count failures. No false success | Pause signing and reconcile partial writes |
| C6 Ballot | 0.75 | Validate against trusted ballot options and type | Invalid, repeated and unknown choices leave no row | Disable ambiguous polls |
| C7 Identity | 0.5 | Confirm both demo overrides absent from production, reject unsafe combinations | Production-mode synthetic delivery. No code in payload or logs | Disable OTP and writes |

### Weekly critical path

**Week 1 · 29 Dec–4 Jan.** Data lead runs C1 → C2 → D1/D2 → D3. Only after schema parity approve deployment of the pending-update and idempotency migrations already tested in isolation. In parallel deliver C3–C7, build P0.5 response filters and OTP handling, start P0.6 intake and staffing, R1 schema validation and R3 provider registration. Check New Year availability. **Go** only with a restored copy, repeatable schema, durable event fixture and assigned coverage. **No-go** blocks dependent write builds and freezes rollout. Continue isolated work on privacy and intake.

**Week 2 · 5–11 Jan.** Backend verifies the existing text-report transaction and replay worker in staging and completes receipt lookup first. Complete P0.5 account isolation and P0.6 restriction, appeal and removal propagation. Run authorization tests. Admit petition S1/S2 and ballot V1/V2 only with spare confirmed capacity after D3. Submit compatible native builds for review by 11 Jan if ready, leaving review and resubmission time without assuming approval. **Go** needs one successful report→receipt→replay→restriction journey on each candidate client, zero mismatches and validated flags. **Any slip** triggers the summary cut list immediately. No catch-up scope in Week 3. Failed report gate means browsing only. Unstaffed moderation means static only.

**Week 3 · 12–18 Jan.** Freeze capabilities. Run three load trials, outage injection, native old/new fixtures, moderation drill and restore. R2 owner rehearses `/unreleased` → `/` behind `portalRoot`, preserves old deep links, query strings and IDs, checks native associations, canonical metadata, redirects and cache invalidation. Reverse the switch and repeat. **Go** requires all selected gates, signed operator review, store availability for included builds and numerical limits below. Otherwise drop unsupported clients server-side or delay. If client isolation cannot be proved, disable that action globally.

**Week 4 · 19–25 Jan.** Release lead opens an allowlisted pilot on 19 Jan with the same production gates. Keep the public root unchanged until approved. Review metrics and reconcile receipts daily. Require at least 48 consecutive healthy hours, a tested rollback and staffed holiday escalation. Pause on a breach. Never shorten observation to meet the date.

**26 Jan · Republic Day.** Confirm holiday staffing and coverage for politically sensitive content. Operator separately signs publication and announcement. R2 lead switches root only if approved. Otherwise preserve safe existing URLs, defer publicity and set the next review after a staffed 48-hour window.

## Engineering tickets

These are original acceptance specifications. Use [ticket status](#ticket-status) for the implementation delta. Estimates roll up to the parent table. API includes the Next.js handlers. “All clients” means Web, Android and iOS. Every ticket preserves public IDs, legacy URLs and original evidence. Disable dependent writes before reverting application logic. Leave additive columns and historical records intact.

| Ticket, owner, days | Scope and dependencies | Migration and backfill | Automated gate | Staging failure → production fallback |
|---|---|---|---|---|
| D1 · Data · 1–2 | P0.1 DB and deploy, includes C1–C2. Obtain inventory and access | Compare migration ledger and physical schema for clean, migrated and push-created stores. Classify missing, equivalent and conflicting objects | Restore isolated snapshot, verify counts, indexes, foreign keys, IDs and repeat startup | Block candidate → freeze upgrades and preserve snapshots |
| D2 · Data · 2–3 | P0.1 DB and API after D1 | Reviewed forward migrations for missing objects. Expand nullable first, backfill deterministic mappings in restartable batches. Quarantine unknown mappings. Baseline only objects proven equivalent | CI compares all three final schemas, repeated upgrades, interrupted backfill and old-client reads | Rebuild disposable copy → retain compatible build, pause dependent writes and repair forward |
| D3 · Backend · 1–2 | P0.1 DB foundation for P0.4 after D2 | Add pending events unique by entity, revision and effect. Add receipts unique by actor, operation and request key. Preserve existing records without inventing past receipts | Abort between business row and event. Verify both roll back. Concurrent identical keys return one result, changed payload conflicts | Reject integration → disable dependent writes and retain undelivered events |
| S1 · Petition · 2–3 | P0.2 DB, API, all clients after D3 and C4 | Add immutable PetitionVersion and nullable support reference. Create version from published wording for future use. Link historical supports only with proof. Otherwise link to a petition-specific unknown marker with no asserted wording. Enforce non-null reference after reconciliation | Verify every support has a reference, unknown stays unknown, public IDs unchanged. Race first signature against edit and reject stale version | Reject migration → freeze edits and signing, keep old evidence and labels |
| S2 · Petition · 2–4 | P0.2 DB, API, all clients after S1, P0.4 and P0.5. Includes C5 | Preserve demand/account uniqueness. Atomically validate displayed version and status, create support, update count, receipt and event. Compare stored counts to distinct support. Separate unknown historical support from verified version totals | Parallel submissions, closed and changed demand, failure before commit and lost reply after commit, private-field allowlist, duplicate replay. Verify all three clients recover own receipt | Hold client rollout → disable signing and reconcile by support ID. Never count unknown evidence as renewed consent |
| V1 · Ballot · 2–3 | P0.3 DB, API, all clients after D3 and C6 | Freeze ballot definition, stable option IDs, eligible scope and policy version. Map only unambiguous historical values. Preserve raw originals under restricted access. Mark unknown choice or intent unknown, publish exclusions or withhold affected result | Reject malformed scales, unknown options, duplicate selections, invalid bounds, stale definitions and closed polls. Test Unicode labels and ambiguous aliases | Block affected fixture → disable affected poll and withhold unreliable totals |
| V2 · Ballot · 2–4 | P0.3 DB, API, all clients after V1, P0.4 and P0.5. Includes C3 | Retain proposal/account uniqueness. Atomically apply replacement, update aggregates and record receipt plus projection. Rebuild derived views from validated rows. Reconcile issue and poll results | Race two submissions, replay an earlier retry after replacement, inject SQL and Mongo failures, verify zero voters and 80/60/40 fixture. Snapshot response, logs and activity for privacy | Reject tally diff → stop voting, hide suspect totals and rebuild from preserved evidence |

**Launch consent boundary.** Require a version ID on every support before enabling signing. Historical unknown markers cannot receive new support. Lock all material fields once any support exists, including recipient, geographic scope and attached terms. Before the first signature an edit creates a new immutable version. Defer post-signature revision, renewed consent and withdrawal UX until reviewed. Never treat migration-day wording as evidence of historical consent.

**Retry boundary.** P0.4 must implement request keys now for reports and any other enabled creation. Persist one key before sending and reuse across retries. Scope lookup to the authenticated actor and operation, compare normalized payloads and return the original receipt on replay. Preserve a durable uniqueness marker beyond response expiry or refuse expired retries. Enforce the existing target/reporter constraint for flags and business uniqueness for signatures and ballots in addition to request keys. Reject unsupported old writes before mutation. Audit every route, including public forms and legacy aliases. Keep unmapped mutations off.

## Configuration contract

**R1 before writes, P1.7 for wider adoption.** The current [loader](../apps/web/src/lib/config/index.ts#L1) imports JSON at build time. The table gives target locations. The ballot policy currently lives at [config/ballots.v1.json](../config/ballots.v1.json). The petition policy exists at the target path and covers transitions only. The feature and moderation policies and capability endpoint are implemented locally. Other proposed files and a common schema validation pipeline remain open. Keep one canonical definition per policy. Migrate applicable keys from [rules](../config/rules.json) and [templates](../config/templates.json) with equivalence fixtures and remove duplicate sources after rollout.

| Proposed versioned JSON | Authoritative inputs | OpenAPI mapping and exposure |
|---|---|---|
| `config/policy/ballots.v1.json` | Types, allowed scales, selection bounds, eligibility, opening and change rules | BallotDefinition includes option IDs, min/max, close time, result denominator, definition version and effective allowed actions |
| `config/policy/petitions.v1.json` | Permitted state transitions, roles, signing states, required consent fields and material fields | PetitionDetail includes version, state, allowed actions and reason code. Keep internal checks private |
| `config/policy/ranking.v1.json` | Mode weights, windows, normalization and flag treatment | FeedMeta exposes algorithm version and explanation codes. No client-side reranking |
| `config/policy/moderation.v1.json` | Escalation thresholds, queue targets, intake limits and reviewer permissions | Private staff schema only. Citizen FlagReceipt exposes status and appeal options |
| `config/policy/features.v1.json` | Environment defaults, minimum client contracts, cohorts and emergency switches | Capabilities exposes only effective booleans and minimum supported contract |
| `config/policy/media.v1.json` | Allowed formats, byte and pixel limits, maximum attachments, processing budgets and variant sizes | UploadCapabilities exposes supported inputs and effective limits. API and worker enforce the same revision |
| `config/policy/media-retention.v1.json` and `storage.v1.json` | Retention classes, expiry, holds, provider, delivery and caching policy | Public disclosures and asset status only. Keep keys, original paths and reviewer rules private |
| `config/policy/search.v1.json`, `search-ranking.v1.json` and `search-synonyms/{locale}.json` | Indexable fields, filters, ordering, page limits, locale aliases and schema version | SearchRequest, SearchResult and availability state. No client access to search credentials |
| `config/policy/errors.v1.json` | Stable code, HTTP status, retry semantics and localized template key | ApiError carries code, safe localized message, request ID and retryable field. Clients use approved copy and a generic unknown-code fallback |

**R1 implementation · 29 December.** [Versioned flags](../config/policy/features.v1.json) are compiled into the server. Only development uses the permissive local profile. Production and other runtimes default to all features disabled. [GET /api/capabilities](../apps/web/src/app/api/capabilities/route.ts) returns effective switches and policy version without caching. See the [operator procedure](handbook.md#capability-controls). These switches express feature availability. Authorization, verified identity, schema readiness and record-level checks still apply.

- The capability test checks 39 core write handlers and six additional Communities and Events method/route combinations. Validate the communication endpoint separately. These counts do not establish complete coverage of future routes. Logout remains available. Complaint intake and authentication have independent switches. The January candidate requires a staffed external complaint pathway while in-app flags are off.
- New media fields on 11 write paths, including comments and reports, are checked independently. Static upload middleware and direct delivery use the delivery switch. Previously cached objects, proxy paths, optimized images and external embeds in older content still require release testing and containment.
- Web and native petition detail consume `acceptingSignatures`. Active ballot responses return `paused` when voting is disabled. Complete other composer, OTP, telemetry and native screen integrations. Keep disabled actions blocked server-side regardless of client behavior.
- Separate ranking, Pulse, search, video, cohort and portal-root switches are still proposals. Do not enable these releases through a general write flag.

1. Validate JSON Schema, enum references, bounds, legal transitions, per-mode weight sums and required locale keys in CI. Reject unknown major versions and invalid combinations. Protect release manifests with review and audit history. No secrets in policy files.
2. Generate P1.7 OpenAPI component schemas and TypeScript, Kotlin and Swift fixtures from the same definitions. OpenAPI specifies shapes and stable codes. Instance-specific bounds and eligibility come from the server. Keep authorization, atomicity and privacy invariants in code.
3. Load a validated immutable policy bundle on the API. Pin each published petition and ballot to its version. Evaluate current safety restrictions and identity on every request. Reject stale displayed versions before committing. Record policy revision on receipts and moderation decisions.
4. Serve a public subset at proposed `GET /api/v1/capabilities` with version, expiry and ETag. Web loads it on navigation, native apps on startup and resume. Refresh before consequential actions and after a version conflict. Never share personalized permissions through public caches. Render returned choices, actions and bounds without local policy constants.
5. Make disable switches effective without rebuilding apps via an audited server-side manifest refresh. On missing, invalid or stale capabilities hide affected controls and reject writes server-side. Test direct API calls with stale clients. Keep complaint contact accessible independently.
6. **Privacy removals override additive compatibility.** Remove private fields immediately. Replay old native decoders with sanitized fixtures. Unsupported clients get a safe update-required message and read-only access. Never restore a private field for compatibility. Roll back to the prior validated bundle only where it preserves safety and pinned definitions.
7. P1.5 and P1.6 require separate flags, disabled by default across API, web and both native apps. Exclude experiments from builds on Week 2 slip. Use existing safe views or suppress inaccurate statistics. Require post-launch sign-off to enable either.

8. Require the media master switch and the relevant capability for uploads or delivery. Keep restriction, purge and deletion paths operational even when publishing is disabled. Stop new indexing independently from public queries. When indexing is paused, continue deletion processing or disable search reads until verified catch-up. Surface the same fallback state in all three clients.

## Authorization and abuse

Use fixtures for anonymous visitor, verified owner, unrelated verified account, scoped moderator, appeals reviewer and institution. Test each permitted and denied operation through every enabled API alias with a different valid record ID. Assert no private fields, side effects or distinguishable private-record existence on denial.

| Record | Read | Create or edit | Moderate or delete |
|---|---|---|---|
| Public report, issue, comment and attachment | Everyone only while visible. Restricted originals require explicit grant | Verified author within policy. Report-only pilot excludes attachments and other creation | Owner may request withdrawal. Scoped reviewer restricts visibility with reason and history |
| Petition and support | Public wording and aggregates. Own receipt only | Author before lock. Signer only for own consent | Reviewer can restrict, never rewrite consent. No cascading destruction of signed history |
| Proposal and ballot | Public definition and allowed totals. Own choice only | Creator before freeze. Eligible account for own ballot | Reviewer may suspend poll. No access to individual choices through moderation |
| Flag and appeal | Own status and assigned reviewers | Reporter submits, authorized reviewer decides | Independent reviewer handles appeals. No self-review |
| Session, draft, preferences and analytics | Own session metadata and settings only. No public analytics records | Account holder manages own settings. Restricted services write events | Own session revocation. Controlled retention process for restricted data |
| Institutional reply | Public after approval | Verified delegate within jurisdiction only | Reviewer handles disputes. Institution cannot remove criticism |

**Existing coverage.** `lib/anti-bot.ts:121–150,214–282` implements origin, honeypot, conditional Turnstile, fingerprint/session limits and session binding. Native handling differs. `api/auth/phone/request/route.ts:36–61` sets 8/hour at the gate, 5 per phone and 12 per fingerprint. Verification uses 20/hour and failure buckets at `verify/route.ts:30–89`. Reports, flags and uploads set 20, 30 and 20 per hour respectively at `api/reports/route.ts:131`, `api/flags/route.ts:30` and `api/upload/route.ts:88–94`. These are source settings, not proof of effectiveness.

**P0.5 and P0.6 proof.** Test atomic limit enforcement under simultaneous requests, expiry and legitimate shared connections. Confirm consistent native and web outcomes. Set provider spend alerts and an approved hard SMS cap before enabling OTP. Stop sends and show retry guidance on budget exhaustion. Monitor coordinated duplicate-account activity without presuming one phone equals one citizen. Deduplicate flags, rate-limit bursts and route suspicious surges to human review. Bound upload bytes and processing concurrency before accepting media. Test with synthetic fixtures and a fake SMS provider.

## Operator and counsel review

**R3 release dependency.** The following are questions for qualified Indian counsel and the operator. Confirm service classification, territory, applicable amendments and clock triggers before opening. Record the written determination, escalation contacts and review date.

- **Grievance handling.** Review the [MeitY consolidated IT Rules, Rule 3](https://www.meity.gov.in/static/uploads/2026/03/0b576f2071694b52e4cd6bb1b6dfab1e.pdf#page=11) and [February 2026 amendment FAQ](https://www.meity.gov.in/static/uploads/2026/02/49d4c4b42fc2d3dce00e0fdcf7ed1389.pdf#page=12). Confirm publication of the grievance officer's name, contact and intake mechanism. Model acknowledgment within 24 hours, general resolution within seven days, specified removal grievances within 36 hours, covered intimate or impersonation complaints within two hours and qualifying orders or notices within three hours. Separate these clocks by trigger. Counsel must confirm exceptions, preservation and appeal duties.
- **Staffing consequence.** Timestamp intake immediately, page urgent cases around the clock, escalate to the deputy after 10 minutes and require human triage within 15. Test a night and holiday handoff through actual access restriction. A daily queue review cannot meet a two-hour window. Without coverage keep public user content offline and maintain intake for existing records.
- **Personal data.** [DPDP Rules 2025, Rule 1](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf#page=24) phases commencement. Verify the reported 13 May 2027 milestone for Rules 3, 5–16, 22 and 23 against Gazette publication, corresponding Act provisions and subsequent notifications. Do not assume all obligations begin together. Design notice versions, purpose records, consent withdrawal, access, deletion, retention exceptions and breach escalation now. Rehearse by March and recheck applicability before May.
- **SMS.** Start provider verification on day 0. Obtain proof of DLT principal entity registration, registered header, approved OTP template and provider mapping. Check delivery against the exact template before enabling sends. See [TRAI sender guidance](https://trai.gov.in/advice-to-senders).
- **Sensitive participation.** Obtain decisions on petition recipient disclosures and legal effect, political and election content, allegations naming individuals, children's eligibility and consent, evidence preservation and correction rights. Defer unsupported flows. Publish operator identity, privacy notice, terms, complaint channel and appeal reviewer on all surfaces before the pilot.

## Launch work

### P0.1 — Make database upgrades reproducible

**Global gate · Data and release**  
[Entrypoint](../docker/entrypoint.sh) · [Migration history](../prisma/migrations) · [Schema](../prisma/schema.prisma)

The original review reported that replaying committed SQL in an empty in-memory SQLite database left 12 schema models without matching tables. The revised container blocks startup on Prisma drift or a failed migration preflight. Use the [read-only diagnostic report](sqlite-upgrade.md#diagnose-a-blocked-restore) to compare ledger gaps and physical schema independently. Existing databases initialized through schema push may differ from migration-built databases. The table comparison did not establish column or index parity.

| Area | Missing tables in the replay |
|---|---|
| Identity and community | PhoneSettings, AnonFollow, CommunityShare |
| Participation | EngagementVote, EngagementComment, ContentFlag, PublicIdCounter |
| Analytics | VisitSession, VisitEvent, VisitorPhoneLink |
| Public forms | MaintainerApplication, LandingFeedback |

1. Inventory each environment's migration ledger, tables, columns, defaults, indexes, foreign keys and row counts. Preserve a consistent snapshot and test its restoration in isolation.
2. Compare three paths independently — clean install, migration-managed upgrade and an existing database created with schema push. Record drift before altering migration metadata.
3. Generate reviewed forward migrations. Backfill new fields before enforcing constraints. Baseline existing objects only after proving that their definitions match. Preserve already applied migration files.
4. Run migrations once in the deployment process. Remove automatic destructive schema synchronization from startup. Reject an incompatible schema with an actionable error.
5. Compare the final schema against Prisma in CI. Test a second startup with no schema changes. Document backup location, access owner, restoration sequence and expected recovery time.

**Evidence required.** All three paths converge with no unexplained differences. Existing signatures, ballots, public IDs and ownership links survive. A failed upgrade leaves the previous release recoverable. Never run clear or demo scripts against live data.

### P0.2 — Preserve petition consent and accurate receipts

**Petition gate · API and product**  
[Demand handler](../apps/web/src/app/api/demands/%5Bid%5D/route.ts) · [Signing interface](../apps/web/src/components/SignPetitionButton.tsx)

At the reviewed commit the handler could report an unrelated failure as an existing signature and permit changes after signing. The working tree now binds support to immutable revisions, locks signed material, returns private receipts and separates unverified historical support. See the [contract](handbook.md#petition-consent-and-receipt-contract) and [migration checks](sqlite-upgrade.md#petition-consent-migration). Local fixture tests cover concurrent writes, stale versions and unknown historical consent. Keep the release gate open until staging, real-client compatibility and disclosure review are complete.

**Lifecycle v1 · local implementation.** The [policy](../config/policy/petitions.v1.json) allows open unsigned petitions to be edited or deleted. The first signature moves a petition to gathering. An authenticated organizer can close either state through the web detail page. Send `PATCH /api/demands/{id}` with `{"action":"close","versionId":"<displayed version>"}`. Wording edits also require the displayed version. Missing versions return 428 and stale versions return 409. Closure preserves wording, signatures and private receipts, and queues a feed refresh atomically. Check `acceptingSignatures` before offering signing. No public transition reopens a petition or claims delivery or success. Native organizer controls and staging verification remain open.

1. Immediately lock material edits after the first signature. Apply the rule in the API, including concurrent edits. Let organizers append dated updates separately.
2. Check that the session is valid and the demand is accepting support. Recheck the current revision and state inside the write transaction. Initially allow only open and gathering.
3. Commit the signature, count, first-signature status transition and durable projection request together. Use the unique constraint for duplicate detection and verify the existing record before returning an existing receipt.
4. Distinguish a new signature, a confirmed prior signature, a stale revision, a closed petition and a service failure. After an uncertain network response, retrieve the citizen's existing support before retrying.
5. Add immutable petition versions with title, text, ask, recipient, publication time and revision reason. Bind support to the displayed version. After launch, preserve the old total separately when a new demand requires renewed consent.
6. Where historical wording cannot be reconstructed, mark it unknown. A snapshot taken during migration cannot prove what earlier signers saw.
7. Review the need for name, postal code and repeat phone entry. Explain recipient disclosure before consent. Separate public display, private verification and inclusion in an actual delivery. Define withdrawal rules before and after delivery.

**Evidence required.** Two simultaneous requests produce one signature and one count increment. Failure before commit produces no receipt. Failure after commit leaves a retrievable receipt. A stale screen cannot sign revised wording. A closed petition refuses new signatures.

### P0.3 — Define valid ballots and honest results

**Voting gate · API, data and clients**  
[Vote handler](../apps/web/src/app/api/votes/%5Bid%5D/route.ts) · [Proposal creation](../apps/web/src/app/api/proposals/route.ts) · [Tallies](../apps/web/src/lib/ballot.ts#L57) · [Vote form](../apps/web/src/components/VoteForm.tsx)

The local vote route validates choices and returns aggregate results. Checklist percentages use valid participants. Malformed and ambiguous ballots remain in SQLite and contribute only to the exclusion count. The web form explains exclusions. Historical reconciliation across cached totals and native parity remain release gates.

**Ballot policy v1 · local implementation.** New proposals save a [versioned policy](../config/ballots.v1.json) in the same transaction as the proposal. The [migration](../prisma/migrations/20261229120000_ballot_definition/migration.sql) locks material fields and ordered choices at publication. The proposal ID and frozen position identify each option. The API still accepts existing choice values. Definition IDs are mandatory, including on retry. Missing IDs return 428 and stale IDs return 409. Verify client compatibility before enabling voting.

- The existing verified phone session is the only supported eligibility rule. No residency check is implied. Omitted opening time means publication time. Omitted closing time means no automatic deadline. Explicit timestamps use UTC with a Z suffix. Opening is inclusive and closing exclusive.
- The API returns `scheduled`, `open`, `closed` or `review`. Only open polls accept new votes or replacements. A matching retry can recover an earlier success after closing. Missing definitions and changed policies pause writes. Keep versioned policy files immutable.
- No original policy was inferred for legacy proposals. Preserve their URLs and results. Publish a separate prospective poll if the original terms cannot be established. Android and iOS detail screens now read availability and selection bounds, display exclusions and send definition IDs. Verify both builds on devices before rollout. Expose scheduling in authoring screens and review legacy totals against source evidence.

| Ballot | Accepted choice | Result label |
|---|---|---|
| Likert | One defined scale value | Share of participants per scale value |
| Preference | One listed option ID | Share of participants per option |
| Checklist | Distinct listed option IDs within configured bounds | Participants selecting each option |

- Validate option definitions when creating a poll. Give each option a stable ID and display order. Freeze wording and options when voting starts. Define opening, closing, timezone, eligibility, visibility and change rules.
- Enforce the same rules on the server for all clients. Reject missing, unknown, duplicated, empty, malformed or out-of-range choices before persistence.
- Preserve one current ballot per account and proposal. Treat an allowed edit as a replacement. Update counts from the previous and next choices in one transaction or derive them from committed rows.
- Return an explicit receipt and public aggregates. Exclude voter keys and phone hashes. Remove individual ballot choices from general activity metadata. Review historical activity retention and visibility.
- Show the sample size, zero-count options, rounding policy and last update. Label polls as voluntary community participation. Phone verification alone establishes neither residency nor representativeness.
- Audit existing JSON choices against the original definitions. Report ambiguous records separately, retain originals for review and reconcile totals before publishing revised results.

**Worked acceptance example.** With 100 participants and option counts 80, 60 and 40, display 80%, 60% and 40% of participants. Explain that multiple selections are allowed. A separate share-of-selections view would show approximately 44%, 33% and 22%. With zero participants show an empty state.

### P0.4 — Separate durable actions from feed updates

**Global gate for enabled writes · Backend and operations**  
[Feed route](../apps/web/src/app/api/feed/route.ts) · [SQLite feed](../apps/web/src/lib/feed-from-sqlite.ts) · [Dual-write decision](adr/0003-dual-write-strategy.md) · Roadmap #30 and #36

At the reviewed commit the feed returned 503 before reaching SQL fallback on connection failure. The local [feed route](../apps/web/src/app/api/feed/route.ts) now offers a limited chronological view and the [projection worker](../apps/web/src/lib/projection-worker.ts) can retry pending deliveries. The ordered queue still blocks behind a failing event. Require [D4](#media-and-search-delivery-plan) before adding search or media consumers. Keep staging recovery tests open.

1. List each content type and its authoritative store. Identify Mongo-only records before attempting any rebuild. Preserve those records separately until migrated.
2. Commit a durable pending update with each SQL change. Store event ID, entity ID, revision, action and creation time. Keep sensitive payloads out of this queue.
3. Apply updates by entity and revision. Reprocessing an event must have the same result as processing it once. Preserve deletion markers so a delayed update cannot recreate removed content.
4. Start with a small scheduled reconciler if sufficient. Track attempts, oldest pending age, last failure and manual replay. Rebuild totals from authoritative records instead of repeating increments.
5. On feed failure, offer a limited recent SQL-backed list only where visibility, filters and deletion rules can be honored. Otherwise show a clear temporary failure. Distinguish a genuine empty search from a failed dependency.
6. Test a rebuild into a separate collection. Compare IDs, visibility, counts and representative cards before switching reads.

**Evidence required.** Pause Mongo in staging, submit a vote and signature, then resume it. Both receipts remain correct. Replay twice, including out-of-order edits and removals. Counts reconcile and deleted posts stay hidden.

### P0.5 — Protect identity through the entire journey

**Global gate · Identity, privacy and clients**  
[Write guard](../apps/web/src/lib/anti-bot.ts) · [OTP verification](../apps/web/src/app/api/auth/phone/verify/route.ts) · [Telemetry](../apps/web/src/lib/telemetry.ts) · [Autosave](../apps/web/src/components/useCreateDraft.ts) · Roadmap #33

- Retain session-derived identity. Return a typed actor to services so handlers do not depend on mutation of the incoming request body. Separate restricted account IDs, public pseudonyms, ballot records and analytics IDs.
- Use allowlisted response fields across detail, list, create, edit and error paths. Add automated checks for internal voter, author and signer keys, raw contact details and private metadata.
- Consume a valid OTP atomically once. Test expiration, resend, simultaneous verification, delivery failure and logout. Confirm production configuration suppresses development OTP output. Explain the current revocation of other sessions on login until a multi-device policy ships.
- Explain that a stable public Janark ID connects posts across topics and locations. Show what is public before publishing. Review whether visitor-to-phone linking is necessary. Disable optional linkage pending a documented purpose, retention period, access policy and deletion process.
- Scope browser drafts to the current account or anonymous session. Offer a no-save option for sensitive reports. Cancel pending autosave on discard and logout. Expire old drafts and handle existing unscoped drafts without displaying them to another user.
- Inventory analytics, logs, uploads, backups and support exports. Define what account deletion removes, what must be retained for record integrity and how citizens can request export or correction.

**Evidence required.** A second person on a shared browser cannot see the previous person's draft or private participation. A public response snapshot contains only approved fields. OTP concurrency tests create a single successful verification.

### Profile and post integrity

**Implemented locally.** [Profile guards](../prisma/migrations/20261229150000_profile_links/migration.sql) reject missing or conflicting author references on new linked records, self-follows and dangling follow endpoints. They protect referenced profiles from deletion or reassignment. [Civic authors](../prisma/migrations/20261229160000_civic_authors/migration.sql) stores the verified author with each new issue and proposal in the same SQL write. Historical records without authorship evidence remain unattributed. No placeholder profile is created.

[Profile reads](../apps/web/src/app/api/profiles/%5BanonId%5D/route.ts) require supplied keys to agree. Authored content includes shares, attributed issues and proposals, and standalone feed posts. [Follow counts and directories](../apps/web/src/lib/profile-graph.ts) use the same valid relationships. [Feed checks](../apps/web/src/lib/linked-cards.ts) compare typed mirrors with their SQL sources. Browser navigation was verified from feed to profile and back to the same post.

**Local audit, 29 Dec 2026.** All 25 profile responses matched SQLite for 74 authored posts and follow counts. The local SQLite file had no invalid author references across 278 records, no invalid follow endpoints, no broken SQL reply parents or ambiguous public IDs. The 30 issues and 30 proposals without SQL authors remain separate. Nine comments reference MongoDB posts. The configured MongoDB instance was unavailable, so their targets and the actual mirror population remain unverified. Isolated Mongo tests covered missing authors and removal lag.

**Release gate.** Run the [read-only audit](handbook.md#profile-link-audit) on the candidate copy. Verify the Mongo references, reinstall both migrations on an isolated legacy copy, exercise native profile navigation and confirm current visibility decisions on every surface. Author checks alone do not implement post takedown.

### P0.6 — Operate moderation and evidence handling

**Public content gate · Trust, operations and media**  
[Flags](../apps/web/src/app/api/flags/route.ts) · [Uploads](../apps/web/src/app/api/upload/route.ts) · [Storage decision](adr/0001-storage-provider.md)

**Implemented locally, gate still closed.** The existing SQL unique key covers one reporter per target type and ID. No migration or historical rewrite is required. POST returns the original receipt on retry, including after a lost response. Changed details are discarded and the web form states this. New complaints generate no activity or analytics events. The feed omits raw counts. Targets remain unverified during intake. Do not infer an offence from a report.

[Policy](../config/policy/moderation.v1.json) defines categories, input bounds and triage targets. The reviewer API lists urgent and routine intake separately. The [additive migration](../prisma/migrations/20261229130000_moderation_history/migration.sql) records detail access and revisioned assignments, releases, escalations, dismissals and reopenings. Existing cases start at revision zero with no inferred decisions. Concurrent claims compete for one revision. Failed audit inserts block detail delivery. See the [operator procedure](handbook.md#complaint-intake-and-review). Run `npm run validate:moderation` against disposable SQLite for concurrency, failed inserts, unavailable MongoDB, field exposure, paging and access revocation. Repeat on staging with native clients before enabling flags.

**Comment visibility implemented locally.** [Comment holds](../prisma/migrations/20261229140000_comment_holds/migration.sql) restrict and restore SQL comment threads by complaint. The API filters replies and civic ranking inputs. Tests cover simultaneous holds, preserved descendants, blocked edits and late replies, restoration, interrupted writes and missing triggers. [Operator steps](handbook.md#comment-restriction-and-restoration).

**Local attachment withdrawal.** [Routing](../apps/web/next.config.ts) checks upload paths before public files. The [delivery guard](../apps/web/src/lib/upload-visibility.ts) blocks keys referenced by held comments before opening storage. The optimizer accepts only logo paths. [Rehearsal](handbook.md#verify-comment-attachment-withdrawal) covers aliases, restore, shared keys and rollback. Current lookups scan distinct held attachment URLs. Measure query cost and index normalized keys before scaling.

**Remaining work.** Extend enforcement to posts, independent media decisions, cached copies, counters and native clients. Map public IDs, Mongo IDs and SQLite card IDs to one target before enabling post restrictions. Cover `/p/[publicId]` metadata and body, `/api/feed/[id]`, feed lists, profile and follow queries, hashtag aggregation and SQL fallback. Test loss of Mongo and replay after restoration. Add revision checks against the content itself, deadlines and appeal review. Restrict legacy activity and analytics copies, extend auditing to list access and denied attempts, support follow-up evidence and verify target revisions. Production flags stay off until staff and the complete drill are ready.

1. Add affected content revision, appeal status, actionable queue filters and a reviewer interface. Review history currently tracks the case revision only. Assign a primary and backup reviewer for launch.
2. Prioritize exposed personal information, threats and sensitive allegations. Offer temporary reversible restrictions with review deadlines. Record reasons and notify affected parties where appropriate.
3. Preserve a restricted decision history. Give appeals to a different reviewer where possible. Separate institutional replies from moderation permissions.
4. Apply visibility decisions to detail pages, feeds, profiles, cached previews, media and future search indexes. Test removal and restoration across clients.
5. Enforce upload limits before buffering large bodies. Validate and process media in temporary storage, restrict original access, remove unnecessary metadata from public derivatives and expire unattached assets.
6. Show a preview of identifying details and location precision. Offer removal or redaction before publication. The January pilot accepts text-only reports across all categories. Reject uploads, unapproved asset references and remote media URLs at the API even when an older client shows an attachment control.

**Evidence required.** Rehearse a report containing private information from flag through restriction, appeal and restoration. Check every public surface. Record the response owner, elapsed time and any remaining copies.

## Citizen journeys

The following P1 and P2 sections describe backlog scope. Only the slices scheduled in [After launch](#after-launch) are candidates for the first month. Estimates below cover the first increment only.

### P1.1 — Make the first useful action easy

**Owner** Web lead · **Days** 2–3 · **Depends on** P0.5 · **Gate** Resume through OTP · **Fallback** Keep current navigation

**Product and design** · [Landing page](../apps/web/src/components/LandingPage.tsx) · [Portal shell](../apps/web/src/components/PortalShell.tsx)

Offer “Explore issues near you” and “Report a problem” on entry. Explain Janark's independent status, the public pseudonym and the difference between publishing here and filing a formal complaint. Clearly label demonstration records and exclude them from public totals.

| Step | Expected behavior | Recovery |
|---|---|---|
| Arrive | Choose language and optionally an area | Skip both and browse nationally |
| Discover | Search by place, topic or public ID | Clear filters or expand the area |
| Inspect | See evidence, date, status and responsible institution | Show unknown information explicitly |
| Participate | Request OTP only when required | Preserve the intended action through resend or cancellation |
| Review | Show exact public text, consent and recipient | Return to editing without losing input |
| Submit | Show a durable receipt or pending state | Retrieve status before repeating an uncertain write |
| Return | Find activity, updates and next steps | Offer a direct link and notification controls |

Keep desktop navigation focused on Home, Explore, Issues, Take Action, Pulse and My Activity. Test a shorter mobile bar with Home, Explore, Create, Actions and Profile. Present creation choices as verbs. A report describes an observation, an issue groups a problem, a proposal suggests a solution, a poll measures opinion and a petition requests action.

**Acceptance.** A first-time visitor can browse without location access, begin a report, verify a phone, review the preserved draft and retrieve the published reference after reopening the app. Never submit an action automatically after authentication.

### P1.2 — Turn individual reports into understandable issues

**Owner** Civic lead · **Days** 4–7 · **Depends on** Reviewed location mapping · **Gate** Reversible links · **Fallback** Standalone reports

**Civic product and backend** · [Report composer](../apps/web/src/components/CreateReportComposer.tsx) · [Report API](../apps/web/src/app/api/reports/route.ts)

1. Ask for category, approximate place, observation date, recurrence, description and optional evidence. Separate observation time from publication time. Let citizens mark uncertain details.
2. Suggest related issues using normalized geography, time, category and text. Explain each match. Allow “Add my observation” or “This is different”.
3. Preserve the original report and attribution when linking it. Let reviewers reverse an incorrect merge and record why. Count distinct contributors separately from report volume.
4. Give each issue a stable URL, summary, scope, evidence, timeline, proposed solutions, related petitions, authority responses and follow controls.
5. For sensitive categories, default to coarse location and explain who sees the submission. Make clear that Janark does not dispatch emergency help.

**Example.** Thirty-seven observations of one damaged road can produce one issue with 37 linked reports. If some people submit twice, show the lower distinct contributor count. A report about the opposite carriageway can be detached without losing evidence.

**Acceptance.** Merge, split and reopen the example. All original URLs still work, totals recompute and restricted evidence stays restricted.

### P1.3 — Make discussion useful and controllable

**Owner** Community lead · **Days** 3–5 · **Depends on** P0.6 · **Gate** Mute and removal tests · **Fallback** Keep discussion off

**Community and clients** · [Comment thread](../apps/web/src/components/CommentThread.tsx) · [Engagement](../apps/web/src/lib/engage.ts)

- Offer optional contribution labels for evidence, experience, question, correction, argument and alternative. Keep ordinary replies available.
- Show unanswered questions and arguments on competing sides. Preserve edit timestamps and understandable placeholders for removed parents.
- Support mute, block, flag and appeal. Explain the difference between personal filtering and a platform decision. Downvotes alone should not determine factual accuracy.
- Keep notices, shares and satire distinguishable. Show source, date, correction and expiry on notices. Link shared content to its original and reflect later restrictions. Let citizens reduce entertainment content.
- Add follows for issues and petitions separately from following people. Provide immediate, digest and off settings. Deduplicate updates and avoid sensitive text on lock screens.

**Acceptance.** A reader can follow an issue without following its author, mute a thread, see a corrected source and open a notification directly to the relevant permitted revision.

### P1.4 — Design for place, language and connectivity

**Owner** Mobile lead · **Days** 4–7 · **Depends on** Reviewers and fixtures · **Gate** Accessible core journey · **Fallback** Limit supported scope

**Data, accessibility and mobile**

| Area | Implementation | Acceptance |
|---|---|---|
| Geography | Stable place IDs, local names, aliases, type, parent relations and validity dates. Separate administrative, municipal and electoral boundaries | Two places with the same name remain distinct. Renames preserve historical links |
| Legacy locations | Preserve original strings. Backfill high-confidence matches and queue ambiguous ones | No ambiguous record is silently assigned to a jurisdiction |
| Location choice | Manual selection, optional device location, multiple followed areas and national scope | Denying location access leaves core features available |
| Languages | Shared translation keys, locale-aware dates and numbers, original text and translation provenance | Switching language preserves selected option IDs and signed revision |
| Accessibility | Target WCAG 2.2 AA. Test keyboard order, focus return, screen readers, scaling, non-color indicators and reduced motion | Complete OTP, signing, voting and flagging with assistive technology |
| Connectivity | Text-first mode, compressed previews, no autoplay, resumable media and cached reads with timestamps | Interrupted uploads recover. Offline drafts never appear as confirmed civic actions |

Pilot languages with named reviewers. Keep original ballot and petition wording available beside any translation. Re-review translations after material edits.

## Discovery and public statistics

### P1.5 — Make ranking explainable and fair

**Owner** Ranking lead · **Days** 3–5 · **Depends on** Reviewed baseline · **Gate** Fairness comparison · **Fallback** rankingV2 off

**Ranking and trust** · [Scoring implementation](../apps/web/src/lib/trending.ts) · [Feed API](../apps/web/src/app/api/feed/route.ts)

The current trust component uses `1 / (1 + 2.2 × flagCount)`. One flag moves this component from 1 to approximately 0.31. The final score also applies a trust multiplier. This is a component change, not a 69% drop in the complete ranking.

1. Separate pending reports from confirmed findings and overturned decisions. Route urgent concerns to review. Make temporary visibility decisions explicit and reversible.
2. Compare the current candidate-window maxima with bounded rolling baselines by geography and category. Test whether a single unusually large item reshuffles unrelated local results.
3. Offer chronological, nearby, trending, needs attention, taking action, recently updated and resolved views. Show one understandable reason per recommendation.
4. Run candidate changes against the same historical sample before switching. Compare small-area coverage, content diversity, repeat exposure, meaningful actions and erroneous demotions. Include new posts and low-volume areas.
5. Version the scoring configuration. Record the comparison, approve rollout and retain a switch back to the prior version. Keep paid material out of civic priority calculations.

**Acceptance.** A reviewer can explain a sampled ranking change. Reversing a moderation finding removes its effect. A new village report has a discovery path even when national traffic spikes.

### P1.6 — Measure participation and progress accurately

**Owner** Analytics lead · **Days** 3–5 · **Depends on** Reconciled cohorts · **Gate** Independent count check · **Fallback** pulseV2 off

**Analytics and product** · [Statistics service](../apps/web/src/lib/services.ts) · [Pulse](../apps/web/src/components/DashboardClient.tsx)

Use **distinct issues reaching a documented milestone for the first time during the reporting period** as the primary progress measure. Count each issue once per period even when several milestones occur. Publish the milestone breakdown and reopened count alongside it. Do not count likes, repeated edits or a restored status as new progress.

| Metric | Definition and safeguard |
|---|---|
| Registered accounts | Count verified account records. Avoid claims about unique residents or citizens |
| Participating accounts | Distinct accounts completing a defined civic action during the period |
| Corroboration rate | Corroborated issues divided by eligible submitted issues in the same cohort |
| Delivery rate | Distinct eligible petitions with proof of delivery divided by eligible petitions |
| Response time | Median time from documented delivery to first attributable response. Show unanswered volume separately |
| Confirmed outcomes | Independently confirmed issues with partial, disputed and reopened figures beside them |
| Operational health | Oldest pending projection, reconciliation mismatches, failed writes and unresolved moderation age |

Show scope, time range, sample size, exclusions, update time and metric definitions. Suppress small sensitive breakdowns. Exclude demonstration data. Test totals with duplicate reports, repeated votes, removed records and multiple submissions to the same institution.

## Engineering and operations

### P1.7 — Define one contract for three clients

**Owner** API lead · **Days** 2–4 · **Depends on** R1 · **Gate** Shared receipt fixtures · **Fallback** Retain safe contract

**API and platform leads** · Roadmap #31 · [Native parity script](../scripts/validate-native.ts)

- Inventory current routes and active client versions. Publish request, response, authentication, pagination, date and error conventions in OpenAPI. Start with OTP, vote, petition and report operations.
- Use a stable machine-readable error code, localized message, retry guidance and request ID. Distinguish validation, authentication, stale revision, closed action and temporary unavailability.
- Extend the mandatory P0 idempotency key contract to later writes. Reusing the key with a different payload must produce a conflict. Persist the result for a documented retry window.
- Prefer additive changes except immediate privacy removals under R1. Test old native builds against sanitized responses. Document the support window and breaking-change process.
- Share fixtures and schema checks across TypeScript, Kotlin and Swift. Include nulls, Unicode, missing optional fields, large counts and unknown future enum values.
- Keep Next.js routes responsible for parsing, actor resolution, validation and response formatting. Move transactions and lifecycle checks into domain services. Split statistics, issue metrics, ballot tallies, activity, dashboard queries and feed projections out of the existing services module one tested behavior at a time.

**Acceptance.** The same fixture yields equivalent web, Android and iOS screens. A stale client gets a recoverable explanation. An interrupted request cannot duplicate a civic action.

### P1.8 — Establish operational limits before adding infrastructure

**Owner** Platform lead · **Days** 2–4 · **Depends on** R2 metrics · **Gate** Repeatable improvement · **Fallback** Existing infrastructure

**Platform and operations** · Roadmap #28–30 and #35–37

| Signal | First improvement | Escalation criterion |
|---|---|---|
| Slow poll reads | Aggregate valid selections in SQL and reconcile cached totals | Incremental aggregates when repeated measurements miss the agreed latency goal |
| Expensive feed facets | Split volatile posts from place, tag and type metadata. Add deterministic cursor tie-breakers | Cache measured hot reads with explicit freshness limits |
| SQLite write contention | Short transactions, targeted indexes and representative concurrent load tests | Consider PostgreSQL when measured contention or multi-writer requirements exceed the agreed budget |
| Search quality | Maintain fixtures for aliases, local scripts, public IDs and restricted content | Evaluate Meilisearch under [ADR 0002](adr/0002-search-index.md) against those fixtures |
| Media recovery | Rehearse object restoration and orphan cleanup | Select storage and CDN changes based on measured cost, durability and delivery needs |
| Projection delays | Bounded reconciliation batches and visible backlog | Introduce a dedicated worker when sustained backlog exceeds recovery targets |

Set latency, error, recovery time and acceptable data loss targets with operations before load testing. Record the test dataset, request mix, concurrency, p50/p95/p99 timings, failures, database contention and projection lag. Measure normal usage, a popular poll and dependency interruption. Avoid adding a second authoritative store.

### P1.9 — Publish governance and operating commitments

**Owner** Operator · **Days** 2–3 · **Depends on** R3 disclosures · **Gate** Published review · **Fallback** Ads off

**Maintainers and community**

- Reconcile public licensing language with the [license](../LICENSE) and [contributor guide](../CONTRIBUTING.md). Explain permissions and constraints in plain language after review.
- Publish who operates infrastructure, moderates appeals, approves ranking changes and handles conflicts of interest. Publish funding disclosures under FUND-2. Commercial sponsorship is excluded.
- Keep the two preview placements under FUND-1. Paid advertising, commercial sponsorship and targeting based on civic activity remain excluded.
- Publish aggregate transparency figures covering decisions, appeals, reversals and review time. Explain how citizens can request a correction or challenge an institutional claim.

## Media and search delivery plan

**Decision proposed for roadmap #28–30 and #36.** Keep the January pilot text-only. Make the ability to disable uploads, external embeds and unsafe legacy delivery a launch gate. Treat publishing images and adding full-text search as separately approved releases. People must still be able to read civic records and submit text when either dependency is unavailable.

### Architecture decisions and current gaps

| Area | Existing repository decision or behavior | Proposed change |
|---|---|---|
| Storage | [ADR 0001](adr/0001-storage-provider.md) selects SeaweedFS. The [provider registry](../apps/web/src/lib/object-storage/index.ts) supports local disk and the SeaweedFS Filer API | Draft a superseding ADR for AWS S3 Mumbai in production and SeaweedFS over its S3 interface in development. Retain local fixtures. Test both S3 endpoints before claiming parity |
| Media reads | [Delivery](../apps/web/src/app/api/uploads/%5Bfilename%5D/route.ts) now checks delivery policy and sends private no-store headers. Previously served one-year immutable copies need independent invalidation. [Media parsing](../apps/web/src/lib/media.ts) accepts URL inputs | Preserve `/uploads/{key}` via a permission-aware resolver. Route old and new paths through the same decision. Eliminate direct static access to citizen files |
| Search | [ADR 0002](adr/0002-search-index.md) selects Meilisearch and lists eight initial types | Amend the rollout to one unified index for public issues, reports and petitions. Defer the remaining types. Keep comments and private participation out |
| Recovery | [Public post resolution](../apps/web/src/app/p/%5BpublicId%5D/page.tsx) connects to Mongo first. The [outbox](../apps/web/src/lib/outbox.ts) delivers one ordered stream | Resolve SQL-backed public IDs without either discovery service. Give each downstream consumer its own delivery state |

The accepted ADRs remain in force until maintainers record replacements. If production must be self-hosted, require a named SeaweedFS operator, monitored capacity, independent backups and a successful restore drill before enabling images. A private development endpoint and a production S3 endpoint must pass the same tests for signed requests, version selection, read permissions, checksums and deletion. Where capabilities differ, use a bounded API upload or keep that provider disabled.

### Delivery sequence and capacity

The original estimates are **13–18 person-days for media** and **7–10 for search**. They exclude unresolved shared infrastructure, legal review, store approval and additional migration work found during inventory. Adding all image work to the original 23–37 day minimum would bring the estimate to 36–55 person-days before those dependencies. These are planning ranges, not available staffing. The dates below are conditional targets. If the same person owns both tracks, finish one gate before starting the next.

| Ticket and proposed lead | Target and effort | Dependency and scope | Evidence to enable | Fallback |
|---|---|---|---|---|
| M1 · Storage | 30 Dec–4 Jan, 2–3 days | Review ADRs, inventory existing files and references, confirm operator and region, test private storage in isolation | Both endpoints pass access and restore fixtures | No provider switch |
| M2 · API and clients | 5–11 Jan only if separately staffed, 4–5 days | R1, M1. Add asset records, authorization, bounded uploads and attachment checks | Ownership, quota and replay tests on all clients | Reject media server-side |
| D4 · Backend | After core P0 gates, estimate before scheduling | P0.4. Independent delivery records and worker isolation | Stop each consumer separately and verify the others progress | Keep single feed consumer only |
| M3 · Media and trust | 27 Jan–5 Feb, 5–7 days | M2, D4, P0.6. Process images, review, restrict and expire | Cleaning, redaction, restart and takedown drills pass | Text-only reports |
| M4 · Operations | 8–12 Feb, 2–3 days | M3. Migrate verified copies, check links and restore | Reconciled inventory, timed recovery and tested route reversal | Retain private source, hide unverified attachments |
| S1 · Search | 15–22 Feb, 4–6 days | D4, SQL ID resolver, approved public fields and eligibility rules | Rebuild, catch-up, removal and rollback tests pass | Browse and exact ID lookup |
| S2 · Clients and language reviewers | 23–26 Feb, 3–4 days | S1 and P1.7. Query API, filters, language fixtures and gradual rollout | Reviewed query set passes on web, Android and iOS | Disable search reads independently |
| M5 · Media | March review or later, unestimated | Demonstrated demand and independent processing capacity | Separate video safety, accessibility, load and cost approval | Video remains off |

If M1 or M2 competes with the launch critical path, defer it and re-date everything downstream. The January freeze permits containment fixes only. No public images during the technical pilot. No February commitment before confirming capacity for D4, the resolver and language review.

### D4 — Independent delivery and recovery

1. Commit a domain change and its event in the same SQL transaction. Record entity type, stable ID, revision, action and time. Store no media bytes, signed links, phone numbers, signer fields or ballot choices in events.
2. Create one delivery per applicable consumer, unique on `(eventId, consumer)`. Track state, attempt count, next attempt, lease owner and expiry, last safe error code, remote task ID and completion time. Keep the existing feed ordering until its trend accounting can safely tolerate reordering.
3. Deploy new consumers disabled. Preserve current job IDs, delivery markers and pending feed work. Seed new indexes from authoritative public records. Do not replay old feed activity into new user notifications. Avoid running two independent feed writers during cutover.
4. Isolate feed, media and search concurrency, CPU and memory. Claim work briefly in SQL, perform remote work outside the transaction and acknowledge only the current lease. Bound retries and isolate persistent failures for review. Never let a failed image block a signature or a feed update.
5. Re-read source visibility and revision before publishing. Retain removal markers until all consumers and restore paths have caught up. Give restrictions priority. An older retry cannot republish withdrawn material.
6. Monitor oldest pending age per consumer, failed attempts, stuck leases and replay results. Preserve the 60-second feed gate. Set processing and indexing targets from measured trials separately. Alert immediately on a missed restriction.

**Evidence required.** Stop search and media workers while casting a vote and signing a petition. Verify SQL receipts and feed delivery. Restore workers, replay twice and confirm one document and one derivative per revision. Restrict an asset during processing and verify that late completion cannot make it public.

### M1–M4 — Media records and publication

**Data model.** Introduce additive tables and keep existing URLs valid during transition. Treat the following as logical responsibilities that can share implementation where appropriate.

| Record | Minimum information and invariant |
|---|---|
| UploadSession | Actor, asset, permitted size and type, object key, expiry and completion. One accepted object version per session |
| MediaAsset | Stable ID, owner, provider, original key and version, declared and detected types, bytes, dimensions, SHA-256, timestamps, processing version and retention class |
| MediaVariant | Asset, source version, processing version, purpose, key, byte count, dimensions and checksum. One output per variant and version |
| MediaAttachment | Asset, content type, content ID, revision, order, caption and alt text. Validate ownership and parent visibility at attach and read time |
| Moderation and access history | Restricted audit records for decisions, reasons, appeals and original-file access. Retention policy records expiry and authorized holds |

Track processing (`authorized → uploaded → processing → ready`, plus failed, rejected and expired) separately from moderation (unreviewed, approved, restricted, removed). A public read requires a ready, approved variant attached to a visible parent revision. A private preview requires separate authorization. Missing policy, failed checks or uncertain state deny delivery.

**Upload and publication flow**

1. Authenticate the citizen and enforce account quotas before allocating storage. Create the asset and session in SQL before issuing a short-lived authorization for a random quarantine key. Keep quarantine, originals and cleaned variants private with distinct service permissions.
2. Enforce file size at storage ingress or a streaming proxy before buffering. Bind completion to the precise key, stored version, verified length and checksum. Repeated completion must not create a second job. Signed URLs can be reused before expiry, so never process a mutable key without binding the bytes. See [AWS presigned URL guidance](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).
3. Decode and verify content in an isolated worker. Start with JPEG, PNG and static WebP, up to **three images per report, 10 MB each, 25 million decoded pixels and 30 seconds per image**. Reject animation, SVG, HTML, invalid formats and excessive dimensions. Convert HEIC on supported devices or explain how to select another format. Keep video and FFmpeg processing off.
4. Re-encode using Sharp, normalize orientation and verify removal of GPS and other unnecessary metadata. Start with a 2,048-pixel maximum public edge. Measure quality and bandwidth against 300–800 KB previews and 30–100 KB thumbnails. Keep text and evidence legible.
5. Show the actual public preview. Offer crop, blur, redaction and removal. Warn about faces, plates, addresses, documents and children. Route sensitive material to restricted human review. Metadata stripping alone cannot protect people visible in the image.
6. Write a versioned derivative, verify its checksum and recheck authorization before marking it ready. Use asset IDs for civic evidence. Reject unprocessed remote embeds on create and edit, including legacy endpoints. Let the citizen publish text without waiting for images.

**Retention and removal.** Obtain a written purpose, duration and authorized reviewer list for each original class before collection. Keep ordinary illustrations only as long as needed for processing. Retain civic originals only where justified. Apply separate review to sensitive allegations and documents. A checksum establishes byte integrity, not authenticity of a claim.

Expire unused quarantine uploads after a proposed 24 hours. Coordinate expiry with active leases and recovery so pending work is never silently lost. Sweep unattached assets daily after checking references and holds. On restriction, deny reads first, invalidate previews and purge CDN variants. Use short, revocable cache policies. Document that previously downloaded copies cannot be recalled. Regenerate an approved variant only from a permitted retained source. Otherwise require a fresh upload.

**Migration and recovery.** Inventory each old key, referencing record and URL, bytes, checksum and access class. Copy privately, compare counts and source checksums, clean and verify derivatives separately, then map old links to approved variants. Keep unresolved links unavailable. Test direct paths, API paths, feed thumbnails and shared previews. Reversal must never re-expose an unprocessed original.

Enable versioning and daily independent copies of retained evidence to a separate account or approved provider. Restore samples monthly and verify checksums, permissions and deletion records before serving. Apply deletion schedules to versions and backups. Monitor storage, transfer, worker memory, disk, processing failures and costs. For planning, two 3 MB originals plus two 0.5 MB copies per report imply about 70 GB per 10,000 media-bearing reports before backups, thumbnails and transfer. Replace the example with measured inventory and growth.

### S1–S2 — Search and exact lookup

**Resolve public IDs first.** Introduce a SQL resolver shared by search, links and metadata. Preserve existing `/p/{publicId}` and typed URLs. Enforce public visibility before returning a location. Detect cross-table ID collisions and hold ambiguous matches for review. Retain Mongo-only legacy resolution where available. Keep SQL-backed records reachable during simultaneous Mongo and search outages.

**Search contract.** Run pinned Meilisearch Community Edition on a private network. Only the API queries it. Separate read and indexing credentials. Start with one versioned civic index and stable type-prefixed document IDs. Scope v1 to issues, reports and petitions with an explicit public visibility rule for each. Do not index a type lacking that rule.

| Surface | Fields or behavior |
|---|---|
| Searchable | Exact public ID, public title, reviewed summary, geographic names and aliases, petition ask and public recipient |
| Filterable | Type, normalized place hierarchy, category, supported lifecycle state, language and publication date |
| Ordering | Exact ID, exact title, place relevance, matching terms and recency. Keep engagement from overwhelming local relevance |
| Excluded | Internal actor IDs, phone data, ballots, signatures, original media, private notes, pending or restricted material and comments |

Validate pagination, filter names and query length at the API. Recheck candidate IDs, current revisions and permissions in SQL before generating results, snippets, suggestions or previews. Suppress stale counts and facets that could disclose restricted records. Keep sensitive query text out of routine analytics. If search fails, show a clear notice with browse and exact lookup. Never present a service failure as zero matches.

**Index delivery and rebuild**

1. Read the latest eligible SQL record and replace the complete search document or delete it. Persist the remote task ID. Mark delivery complete only after a successful task result. Handle lost acknowledgments and retry failed tasks. See [Meilisearch asynchronous tasks](https://www.meilisearch.com/docs/capabilities/indexing/tasks_and_batches/async_operations).
2. Capture a consistent SQL snapshot and event sequence. Create a new index with reviewed settings. Load the snapshot, catch up subsequent changes including restrictions, then compare eligible IDs, revisions, counts and representative queries.
3. Fence the final handoff, drain changes through the cutover sequence, confirm the swap task and resume delivery to the active index. Keep the previous index private for bounded recovery. Catch it up before any rollback. Record elapsed rebuild time and unresolved discrepancies.
4. Test exact IDs, typographical errors, local scripts, transliteration, alternate spellings, duplicate place names and geographic filters. Include Kolkata, Calcutta and কলকাতা as an alias fixture. Require named reviewers for English, Hindi, Bengali or any other pilot language before claiming coverage.

**Evidence required.** All exact-ID fixtures return the correct visible record. No restricted record appears in results, facets, snippets or suggestions. An older event cannot resurrect a deletion. Stop the engine during indexing, rebuild while editing and removing records, then verify catch-up and rollback. Approve relevance targets with language reviewers before enabling traffic.


## Civic records and outcomes

### P2.1 — Connect existing records without duplicating them

**Owner** Data lead · **Days** 5–8 · **Depends on** P1.2 · **Gate** Reversible links · **Fallback** Existing IDs only

**Domain and data** · [Prisma schema](../prisma/schema.prisma)

Use the current Issue as the starting point for a civic case. Add a separate case record only if a case needs a distinct lifecycle or multiple independent issues. Preserve existing public IDs and links. The following entities are proposed.

| Record | Relationship and invariant |
|---|---|
| IssueReport | Links an issue and report with reason, reviewer and effective dates. One active link per pair |
| Evidence / MediaAsset | References the observation, source, visibility, processing state and public derivative |
| Proposal | Belongs to a problem where known. Preserve standalone polls during migration |
| BallotOption / BallotSelection | Stable option per ballot version. One selection per ballot and option pair |
| PetitionVersion | Immutable wording, recipient, scope and revision reason. One current version per petition |
| Support | References the signed version, restricted participant and receipt time. Withdrawal is auditable |
| Authority / Jurisdiction | An institution can serve multiple areas and categories over different periods |
| Submission | Links the delivered version to the recipient, delivery date, channel, reference and proof |
| AuthorityResponse | Links to a submission and records source, verification and publication status |
| CaseUpdate / Resolution | Append-only transition with actor, evidence, date, reason and disputed state |
| ModerationCase / Appeal | Links to the affected revision, restricted evidence and reviewer decisions |
| AuditEvent | Records consequential actions with minimal metadata and controlled retention |

Introduce relationships as optional first. Backfill in batches, compare old and new reads, resolve exceptions and enforce constraints only after validation. Avoid storing the same real-world status in several writable records.

### P2.2 — Define who can claim progress

**Owner** Trust lead · **Days** 4–7 · **Depends on** P2.1 · **Gate** Evidence drill · **Fallback** Withhold claims

**Civic operations and trust**

| Transition | Who may initiate | Evidence or guard |
|---|---|---|
| Submitted → under review | Intake team | Valid scope and basic completeness |
| Under review → corroborated | Reviewer | Recorded supporting observations or credible evidence |
| Corroborated → directed | Organizer or reviewer | Responsible institution and jurisdiction identified |
| Gathering → delivered | Organizer | Submission receipt for the specific demand version |
| Delivered → acknowledged | Verified institution or reviewer | Attributable acknowledgment |
| Acknowledged → in progress | Institution or reviewer | Dated update with a source |
| In progress → resolution claimed | Organizer, institution or contributor | Outcome description and evidence |
| Claimed → confirmed | Independent reviewer | Confirmation under published criteria |
| Confirmed → reopened | Reviewer | New contradictory evidence or recurrence |

Keep petition progress independent from issue resolution. A delivered petition can concern an unresolved issue. Allow partial fulfillment, disputed evidence, duplicate, out-of-scope, withdrawn and closed states with visible explanations. Preserve prior transitions. Do not infer official acknowledgment from community votes.

**Pilot.** Pick one locality and one category. Identify the recipient, publish a specific demand, record delivery, attach an attributable reply and obtain independent confirmation. Test a disputed response and a reopened case before expanding.

### P2.3 — Build a useful return visit

**Owner** Client lead · **Days** 3–5 · **Depends on** P2.2 · **Gate** Private activity tests · **Fallback** Public timeline only

Give My Activity separate views for authored records, support receipts, followed issues and saved items. Keep private participation out of public profiles. Each timeline entry should show what changed, who supplied the information, what evidence is available and what can happen next. Provide an accessible export of the public case history with private signer and ballot data excluded.

## Verification and release

### Automated checks

Run tests against disposable data and services. Inspect script prerequisites before execution. Protect any existing local database and use synthetic identities, media and SMS delivery.

| Layer | Current entry point or proposed addition | Evidence |
|---|---|---|
| Static quality | `npm run lint`, `npm run typecheck`, `npm run build` | Successful clean build with pinned dependencies |
| Existing validations | `BASE_URL=http://localhost:3320 npm run validate` on a fresh, healthy disposable preview after stopping the outage instance | Includes typecheck, migrations, capabilities, auth, moderation, feed, containment, smoke, features, telemetry, mobile and native source checks. The feature suite writes synthetic records. Rerun smoke after fixtures and count skips separately. |
| Separate checks | `BASE_URL=http://localhost:3320 npm run validate:drafts`, `npm run validate:projections` with an isolated Mongo binary and the [Swift fixture](../scripts/validate-ballot.swift) compiled with the model sources | Record each result independently. Also run the [original web regressions](#additional-findings-and-acceptance-gaps) and [post-launch checks](#consolidated-verification-and-handoff) on their designated fixtures. |
| Database | `npm run validate:migrations` and isolated restore drills | Schema comparison and invariant counts |
| Domain | `npm run validate:containment` and `npm run validate:projections` plus remaining P0 cases | Concurrent signing, voting, OTP and eligibility cases |
| Browser | Add end-to-end journeys for mobile and desktop layouts | Receipts, accessibility checks and failure recovery |
| Native | Compile Android and iOS and run representative emulator or simulator journeys | Build logs and runtime results for both platforms |
| Operations | Add dependency interruption, rebuild and rollback rehearsals | Timed recovery and reconciliation report |

The baseline had 129 static native checks. The [30 December run](#consolidated-verification-and-handoff) recorded 139. Require executable cross-client tests for every enabled operation.

### Cross-client release scenarios

| Scenario | Pass condition |
|---|---|
| Guest opens a shared issue link | Correct content opens without OTP, including legacy links |
| Session expires during composition | Draft survives for the same person and is reviewed before submission |
| Two devices submit the same action | Exactly one effective contribution and consistent receipts |
| Petition changes while the signing screen is open | Old submission rejected and the new wording presented |
| Checklist participant edits a selection | One participant, accurate option counts and clearly labeled denominator |
| A report is removed while cached | Public detail, feed and media access reflect the decision |
| Mongo is unavailable and returns | Committed actions remain visible through receipts and projections recover |
| Device changes account | Private data, drafts and pending requests do not cross accounts |
| Notification opens a closed action | Current status is shown without offering an invalid submission |
| Deployment is rolled back | Compatible application reads existing records and no accepted actions disappear |

### Media and search acceptance tests

**January gate.** Run the disabled-path and outage checks before the pilot. Remaining checks gate only the corresponding later capability.

- [ ] On web, Android, iOS and direct API calls, disabled uploads and external media fields cannot publish. Stop object storage and search, then browse, publish a text report and retrieve the receipt.
- [ ] Confirm legacy static paths, old keys and preview URLs cannot bypass restrictions. Verify existing private files cannot be retrieved by guessing a key.
- [ ] **Images** — reject oversized files, renamed executables, excessive decoded dimensions and disallowed formats. Verify GPS removal, redaction preview, ownership and version checks.
- [ ] **Recovery** — repeat upload completion, interrupt processing and restrict the parent before the worker resumes. Verify exactly one permitted derivative or none if restricted. Confirm expiry handles abandoned objects.
- [ ] **Removal** — test origin, proxy, CDN, thumbnails and all client views. Restore a backup in isolation and prove removed content stays unavailable.
- [ ] **Search** — compare the expected visible set with a rebuilt index. Inject a failed task, stale update and removal during cutover. Verify no leaks through snippets or autocomplete and no effect on feed delivery.
- [ ] **Fallback** — resolve SQL-backed public IDs during simultaneous Mongo and Meilisearch outages. Verify browse links and an explicit unavailable state for unsupported searches.

### Numerical release gates

R2 records the candidate revision, config version, enabled surfaces, fixture size and measured results. Proposed thresholds require operator approval before testing. Use isolated synthetic data and a stub SMS gateway. Run three 15-minute trials at 10 concurrent simulated clients with an 80/20 read/write mix and a 60-second burst at double concurrency. Exercise a hot issue and simultaneous retries. These are initial test parameters, not a forecast. Increase the profile if the planned pilot exceeds it.

Record each run's request count, p50/p95/p99 latency, error rate, queue age and database contention. Use the median of the three healthy p95 values as the first comparison baseline. Each run must independently meet the absolute gates. Run fault injection separately. Never normalize a failed gate into the baseline.

| Measure | Proposed pass condition | Breach response |
|---|---|---|
| Server failures and timeouts | Under 1% of attempted requests in each rolling 15-minute window, counting timeouts once. Below 100 requests investigate each failure before expansion | Pause expansion and isolate affected operations |
| Integrity and privacy | Zero false receipts, duplicate effects, lost committed records, unauthorized reads or private disclosures | Immediately disable affected routes and open incident |
| Projection lag | Oldest undelivered event ≤60 seconds in normal operation. Drain test backlog within 5 minutes of recovery | Switch to safe reads and pause affected writes if lag persists |
| Moderation | Urgent untriaged ≤15 minutes, routine ≤12 hours, zero missed applicable deadlines | Page backup, restrict intake or visibility immediately |
| Recovery | Disable or roll back affected feature within 15 minutes. Restore isolated service within 60 minutes with reconciled receipts | Hold rollout and repeat recovery drill |
| Pilot stability | 48 consecutive healthy hours. Investigate sustained p95 above twice baseline for 15 minutes | Restart observation after remediation |

### Go/no-go checklist

**Open · 0 of 10 sign-offs recorded in this plan.** Keep checks empty until a named owner attaches a dated artifact for the exact candidate and policy version. For excluded scope, record the exclusion and prove server-side denial. Record pilot, opening and announcement decisions separately.

Attach a named person, deputy, timestamp, evidence link and decision to each row in the release record. Blank evidence means no-go. A disabled feature requires a recorded denial test.

- [ ] **Data lead** confirms all three upgrade paths, verified backups, timed restoration, stable IDs, preserved historical evidence and no destructive startup writes.
- [ ] **API lead** attaches retry, authorization, allowlist, ballot, petition and projection evidence for every enabled operation. Check legacy direct routes with flags disabled.
- [ ] **Identity lead** confirms approved SMS delivery, spending controls, production OTP suppression, session isolation and safe logs.
- [ ] **Trust lead** rehearses complaint intake, urgent escalation, restriction across all copies, appeal, reversal and holiday handoff. Demonstrate clocks and backup coverage.
- [ ] **Client leads** record browser, Android and iOS versions, store status, old-build behavior, accessibility, deep links and matching receipts. Explicitly exclude unsupported releases.
- [ ] **Operations lead** attaches three load reports, dashboard and alert delivery, pending-event reconciliation, secret rotation procedure, timed rollback and restore proof.
- [ ] **Operator** publishes verified identity, grievance contacts, appeal pathway, terms and privacy notice. Record counsel and provider decisions.
- [ ] **Release lead** verifies portal switch and reversal, retained legacy links, demo exclusions, feature manifest and incident contacts.
- [ ] **Release lead** records January media denial and outage results. For later releases attach the [media and search evidence](#media-and-search-acceptance-tests), consumer health, approved retention schedule, cost owner, cutover and rollback results. Record separate enablement decisions for image uploads, image delivery, search indexing and search reads.
- [ ] **Final sign-off** records operator and release lead names, revision, policy version, rollout scope, residual risks, rollback authority and next review. Record separate decisions for pilot, public opening and announcement. Either signer can stop release.

#### Local evidence reviewed 31 Dec 2026 IST

Candidate `dd92a9b7a432bed8aae12d81a61c65ad9a6c5d5b` with production policy `2026-12-29.2` (SHA-256 `ab822f35d1cfd51d75dcbb8f9f0112405465d9af7d8b0baf578ef9093b196c88`). All 19 production capabilities were off. The later local network generator is outside this review. Decision remains **no-go** pending the ten records above.

| Area | Local result | Remaining evidence |
| --- | --- | --- |
| Data | 18 clean migrations, seven migration tests, one synthetic report restored and verified in 11 ms with matching dump, integrity and foreign keys | Representative upgrades, backup and timed recovery at release volume |
| API and containment | Projection, feed, auth, moderation and containment suites passed. Denial checks covered 39 core handlers, six participation handlers and 22 media cases. | Enabled scope, production SMS, provider outages and staffed incident rehearsal |
| Clients | Web build passed from tracked files using installed dependencies. Type checks passed. Lint had 43 warnings and zero errors. Swift fixture ran with warnings. 139 native static checks and 43 post-launch tests passed. | Clean build, device matrix, accessibility and store evidence |
| Operations and governance | Telemetry tests and brand check passed locally | Load, alerts, rollback, public notices, provider decisions and named approvals |

#### Critical fixes and deployment prerequisites · 31 December

Local working tree after the candidate above. Repeat verification on a frozen commit before sign-off. All production feature switches remain disabled. No production data or approvals were used.

| Gate | Verified locally | Deployment requirement |
|---|---|---|
| P0.1–2 | Eight migration tests. Startup rejects inconsistent current snapshots, misplaced support, invalid historical versions and count drift without exposing wording or names. | Review historical discrepancies in isolated restores. Never infer historical consent. |
| P0.3–4 | Required ballot definition on submission and replay. Concurrent replacements preserved one vote. Mongo outage, replay, deletion and rollback tests passed. | Keep the ordered queue. A stalled oldest job can delay later work because trends depend on ordered delivery. Run the worker, test alerting and rehearse recovery. |
| P0.5 | Atomic rate reservations, exact production origin checks, provider timeout, failed logout warning and OTP isolation tests. | Configure three independent secrets. Preserve the existing phone hash salt and plan migrations before changing it. Set an operator-approved positive integer `JANARK_SMS_LIMIT_24H` before enabling auth. This counts attempts per fixed 24-hour window per SQLite database. Set provider-side limits separately. |
| P0.6 | Upload envelope bounded, static images decoded and re-encoded without EXIF, collisions refused. Moderation hold tests passed. Production video and animated uploads remain paused. | Mount the existing uploads volume at `/var/lib/janark/uploads`, never expose it through a static server. Check direct, cached and historical paths and rehearse removal and appeals. |
| R1–3 | Production build, policy, feed, telemetry, browser draft recovery, 43 participation tests and 139 native source checks passed. Lint reported 43 warnings and zero errors. Compose config and shell syntax passed. | Local clean installation and both Docker starts subsequently passed. Still require physical devices, production backups, load and rollback drills, named staff and operator decisions. |

Compose binds to loopback for a host reverse proxy. Supply `DOCKER_PHONE_HASH_SALT`, `DOCKER_HUMAN_TOKEN_SECRET` and `DOCKER_IP_HASH_SALT` via the deployment secret store. Use the same canonical HTTPS origin at build and runtime. Explicit HTTP is limited to local demos. Configure the proxy to replace forwarding headers and enforce body limits. Verify public traffic reaches the proxy only. Keep the original volume and pre-change configuration available for rollback, with writes paused until verification succeeds.

#### Security remediation · 31 December 2026

**Production decision remains no-go.** These are local checks on the working tree based on `dd92a9b`. Re-run them on a frozen candidate. No production authorizations are implied.

| Finding | Change | Verification |
|---|---|---|
| 14 production package findings, including four critical | Updated Next.js to 16.5.3, MongoDB driver to 7.10.1, Mongoose to 9.14.2, Sharp to 0.35.6 and Prisma to 7.10.1. Docker uses the locked CLI. | Clean install and workspace each returned zero findings from both `npm audit --omit=dev` and `npm audit`. This measures known registry advisories at test time. |
| Additional development dependency findings | Updated the test tools and resolved the shared MongoDB driver at the workspace root. Overrides pin MongoDB, Effect and mysql2. | Dependency tree validation passed. Retest MongoDB fixtures when changing the overrides, and retire each override once upstream ranges resolve safely. |
| Next process remained alive after configuration rejection | The Node startup hook exits before starting workers on a rejected production configuration. | `npm run validate:startup` after the production build confirmed exit code 1 without secrets. With synthetic configuration the server returned HTTP 200, no-store, security headers and 19 disabled capabilities. |
| Release regressions | Repeated the build against a disposable migrated SQL store and the locked dependencies. | Type checking, 8 migration checks, 6 containment checks, authentication, moderation, projection replay, feed, policy, telemetry, 43 participation tests and 139 native source checks passed. The browser draft journey passed. Device and real provider tests remain open. |

**Docker result.** The isolated ARM64 image `7530623cb6b0` passed two starts with the same synthetic SQLite report, database integrity and all 19 capabilities closed. An unexpected table in the disposable copy caused startup to exit with code 1. No production proxy, data or external providers were exercised.

**Reproduction.** Use an isolated checkout and disposable databases. Run `npm ci`, `npm ls --all`, both audits, `npm run build` and `npm run validate:startup`. The startup test requires the January policy to stay closed. For Docker, build with `docker build --build-arg NEXT_PUBLIC_SITE_URL=https://example.test -t janark-verify:final .` and run `node scripts/validate-container.mjs janark-verify:final`. The test creates its own migrated database and anonymous volumes, disables external networking and publishes no ports. Do not deploy the test image with the example origin.

### Incident and rollback sequence

1. Page the primary and deputy, pause the affected capability and preserve the complaint channel. Hide unsafe content even if writes are already off.
2. Record time range, version, request IDs and scope without copying private payloads. Preserve evidence and alert the operator for any disclosure.
3. Restore the last safe policy and compatible application. Never undo privacy fixes or blindly replace a live database. Recover into isolation and reconcile accepted writes since the snapshot first.
4. Verify receipts, projection lag, visibility and account separation. Obtain sign-off and restart observation before expansion.
5. Record corrective actions, regression tests and any required notices after counsel review.

## After launch

Count from the first public opening. If the date moves, shift these windows with it. The named release owner retains responsibility until a documented handover.

| Period | Owner and scope | Exit or fallback |
|---|---|---|
| P1 days 1–7 | Operations and trust review mismatches, failed receipts, moderation age and coverage daily. Confirm real traffic against the pilot baseline | Every discrepancy has an owner. Keep affected actions paused until reconciled |
| P1 days 8–30 | Assign only the P1.1 report-resume journey and P1.7 receipt fixtures if capacity permits. Finish deferred P0 gates before adding features | Complete the task on each supported client. With insufficient capacity, retain stabilization only |
| Optional M1–M4 and S1–S2 | Follow the [conditional schedule](#media-and-search-delivery-plan) only with separate capacity after D4 and the relevant gates | Keep text-only reports and existing browsing if work slips. Do not displace unfinished P0 tasks |
| P2 days 31–90 | Civic lead pilots P2.1–P2.3 for one place and one category. Schedule P1.2–P1.4 and remaining P1.7–P1.9 individually as dependencies allow | One evidenced case from report to independently reviewed outcome, including dispute and reopening. Stop expansion on unresolved privacy issues |
| P2 separately approved experiments | Ranking and analytics owners may propose P1.5 and P1.6 only after reliable baseline data, moderation review and capacity sign-off | Separate flags, comparison cohort and rollback test. Default off if evidence is inconclusive |
| P3 after 90 days | Platform lead evaluates measured triggers below. Allocate one bounded experiment at a time | Require before/after measurements, cost and named recovery owner before adoption |

**P3 triggers.** Review PostgreSQL if write contention still breaches the error gate in two representative runs after indexing and transaction tuning. Consider dedicated workers if projection lag breaches 60 seconds in two consecutive 15-minute periods after batch tuning. Evaluate caching only for repeatable read bottlenecks. Expand search beyond the first three types only after measured relevance, visibility and recovery results justify it. Expand regions only with language reviewers, local escalation and coverage. Defer infrastructure without measurable benefit.

**Recurring operations.** Propose daily consistent backups of each durable store and media inventory, with protected off-host copies and monitored incremental recovery for accepted writes. Verify backup completion daily, restore an isolated sample weekly, run a full timed recovery monthly and before major upgrades. Reconcile across stores. A daily snapshot alone cannot guarantee recovery of intervening writes. Hold consequential writes unless the operator signs a recovery objective and a drill demonstrates it. Keep production secrets out of Git, JSON bundles, client apps and logs. Limit access by role, rotate on personnel changes or exposure and test revocation. Publish a primary and deputy rota with alert delivery tests at handoff.

## Open decisions

| Decision for the operator | Recommendation pending confirmation |
|---|---|
| Is the preview live and what records exist? | Treat as live, verify aggregate inventory and preserve evidence before deployment |
| Who is available on which days, including New Year and Republic Day? | Name roles, deputies and store release contacts. Compare actual days with the capacity table before committing |
| India only, and which legal entity operates Janark? | Limit the pilot to a confirmed scope with published operator and grievance details |
| Which surfaces may launch and who can stop them? | Authorize at most text reports, safety flags and safe browsing for the initial pilot. Delegate immediate stop authority to the incident lead |
| What service and recovery targets are acceptable? | Approve or tighten the proposed limits before tests. Require zero unexplained loss of acknowledged civic actions |
| Which personal fields, session rules and ballot policies are justified? | Minimize collection, explain existing session revocation, lock signed content and disclose ballot replacement rules before opening |
| Where will the app, SQL store, originals and backups reside? | Confirm operator, region and data-location obligations with counsel before approving S3 Mumbai or an alternative |
| Who builds and operates media and search? | Name primary and backup operators, allocate separate days for D4 and the SQL resolver and set monthly cost alerts |
| How much historical media exists and what must be preserved? | Count files, bytes and references, measure growth, approve retention and reviewer access by evidence class before collecting originals |
| Are videos or more than three images essential? | Start with three static images only after the image gate. Reassess video in March or later |
| Which ADR changes and languages can be approved? | Record the storage decision and narrower search pilot, then confirm reviewers per language before rollout |
| Announce on 26 January? | Decide after pilot evidence and holiday coverage. Reschedule rather than waive a gate |

## Change log

- 30 December 2026 · Checked QA priorities, links, capacity totals, release checklist and validation commands against the checkout. Corrected the tally source, historical audit labels and fixture instructions. No release gate changed.

- 30 December 2026 · Matched all four QA passes to the 39 local fixes. Added per-issue release checks, outstanding build and HTTP decisions, scale tests and participation review cases.

- 30 December 2026 · Consolidated remaining engineering, preview limits, release decisions, regression coverage and conditional work across the product. Retained the January gates and dated evidence.

- 29 December 2026 · Scoped five web composers to verified tab sessions, added private report receipt lookup and checked cross-tab account changes. Native process recovery and real-device verification remain open.

- 29 December 2026 · P0.5 now atomically claims OTPs, replaces sessions and separates visit ingestion from phone verification. Real-device testing remains open.

- 29 December 2026 · Implemented R1 production defaults, capability discovery, mutation denials, media controls and direct handler tests. Deployment proof remains open.

- 29 December 2026 · Audited the working tree against the baseline. Added the remaining-work register, release dependencies, database decision, reproducible check results and deferred acceptance criteria. Kept every operational sign-off open.

- Added a text-only January cut line and separately gated media and search tickets. Distinguished the current working tree from the original review.
- Required independent consumers, SQL-backed public ID lookup and controlled legacy delivery before expanding the existing architecture.

- Replaced a parallel feature schedule with containment, schema parity, durable events, protected writes and a limited technical pilot.
- Moved retry safety, operator disclosures, abuse handling, load tests and portal rollback ahead of release because the first real write depends on them.
- Narrowed petition work to immutable consent references and locks. Deferred revision UX and isolated unprovable history.
- Made ranking and Pulse opt-in experiments. Separated post-launch backlog from committed capacity and added explicit recovery and release evidence.

### JanarkNLogo rollout

The supplied vectors in `apps/web/public/logo/JanarkNLogo*.svg` are the source for web, Android and iOS. Keep all three people in every Janark logo, including compact headers, navigation drawers and app icons. Reserve the one-person variant for browser favicons. Use white and mint on dark surfaces. The black variant is available for single-colour use. Existing public PNG URLs remain valid.

Run `node scripts/build-brand.mjs` after changing the vectors and `node scripts/build-brand.mjs --check` to verify generated assets, including the 8-bit RGBA PNG embedded in both 32-bit ICO files. Verify the running Next.js server returns 200 for the favicon and landing route. Before release, check the header, drawer, login and launcher on both native platforms, including dark themes and Android icon masks. Check the browser tab and installed Apple touch icon after clearing any cached old artwork.
