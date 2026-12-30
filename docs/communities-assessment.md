# Janark Communities · design for approval

> **Current implementation record** · The proposal below was approved for isolated development. [Local integration, test results and remaining blockers](../post-launch/README.md) supersede its original handoff status. Public activation remains disabled.


30 December 2026 · Revision 2 · Working tree based on d8803d2 · Awaiting approval

**Decision requested.** Approve incremental development of a functional public-community MVP alongside [independent Events](events-assessment.md). The [shared sequence and readiness gates](communities-events-delivery.md) govern both modules. The first readable page is a development milestone. MVP completion requires participation, governance, moderation, and shared event links. Public activation is a separate decision for every capability.

January stays on its existing release plan. After design approval, isolated development can start before January sign-off. No public exposure, production migration or use of real account data follows from development approval.

## 1. Findings and release boundary

[Product](product.md) defines free public reading and phone verification for actions. [Release plan](improvement-plan.md) records NO-GO for pilot and public writes against an older baseline. Its 19 January pilot and 26 January public decision are independent of Communities. [Preview findings](issues.md) are local evidence. Deployment settings, production data, moderation coverage and physical-device parity remain unverified. The working tree includes local edits, so a commit alone does not reproduce this assessment.

| Inspected evidence | Consequence and required work |
|---|---|
| [Explore](../apps/web/src/app/explore/page.tsx) fetches hashtags for Communities, matches words in notices for Events and displays petition status for Impact. [Navigation](../apps/web/src/lib/portal-nav.ts) points at an Explore query. | No community, verified event, membership or proven outcome is implied. Preserve topic discovery. Never convert a hashtag, notice, follower or post into a group, event, outcome or membership. |
| [Prisma](../prisma/schema.prisma) and [migration history](../prisma/migrations) contain 18 migration directories through civic authors. The reconciliation migration adds CommunityShare. Profile-links adds identity triggers. CommunityShare stores caption, media, location strings, authorship and optional issue/petition links. AnonFollow relates people. | Neither table represents membership. Preserve existing share URLs, public IDs, triggers and evidence. New tables start empty. No membership or location inference. |
| [Feed](../apps/web/src/app/api/feed/route.ts), [SQL fallback](../apps/web/src/lib/feed-from-sqlite.ts), [models](../apps/web/src/lib/mongo-models.ts), [services](../apps/web/src/lib/services.ts), [engagement](../apps/web/src/lib/engage.ts) and [discussion creation](../apps/web/src/app/api/discussions/route.ts) | Mongo feed projections coexist with direct Mongo Discussion and FeedPost creation. Existing limit-based candidate slicing is insufficient for stable community cursors. Enable each type only after a SQL resolver can establish identity, visibility, author, version and removal. Block Mongo-only discussions pending separate canonicalisation. |
| [Outbox](../apps/web/src/lib/outbox.ts), [worker](../apps/web/src/lib/projection-worker.ts), [projector](../apps/web/src/lib/project-civic.ts) | Transactional enqueue and targeted requestRefresh cover reports, petitions and proposals. Oldest-job retry can stall later jobs. Trend watermarks do not prove independent rebuild, deletion safety or community ordering. Isolate dispatch before adding new kinds. |
| [Search ADR](adr/0002-search-index.md), feed and explore handlers | Meilisearch is a decision. No working community index or shared full-text client was found. Start with safe SQL matching behind existing query conventions. No new engine. Current country/state/district/town fields and labels lack stable area identities. |
| [OTP](../apps/web/src/lib/otp.ts), [session](../apps/web/src/lib/session.ts), [identity](../apps/web/src/lib/identity.ts), [write guard](../apps/web/src/lib/anti-bot.ts) | Reuse OTP consumption, expiry/revocation, same-origin, challenge and rate checks. Resolve session phone hash privately to PhoneIdentity.id. Only anonId is for display. OTP establishes phone access alone. Existing login prompts do not prove safe action continuation. |
| [Flags](../apps/web/src/app/api/flags/route.ts), moderation handlers, ContentFlag, ReviewEvent, ReviewAccess, CommentHold and [moderation policy](../config/policy/moderation.v1.json) | Duplicate reporting protection and reviewer history exist. Existing queue is platform-scoped and can return internal reviewer identifiers. Never grant managers access to its raw response. Add scoped cases, assignments, redaction, appeal and conflict handling. No reusable membership notification inbox found. |
| [Policy](../config/policy/features.v1.json), [resolver](../apps/web/src/lib/capabilities.ts), capabilities API | Production file defaults switches off, development differs. Private no-store response exists. No community controls, policy freshness guarantee or complete OpenAPI contract found. Coordinate with P1.7. |
| [Web shell](../apps/web/src/components/PortalShell.tsx), HomeTrending, FeedDiscovery, Ui, Icons and globals.css | Reuse portal helpers, Lora/Inter, theme variables, cream/navy, gold accents and shared cards. Existing SVG wrappers are not evidence Lucide is installed. Approve a small Lucide adapter with accessible text labels before adding imports. |
| Android JanarkApi.kt, SessionStore.kt, JanarkNav.kt and iOS APIClient.swift, SessionStore.swift, Routes.swift, JanarkNav.swift | Existing feed, share, profile and session paths are useful. No matching group contract, return flow or offline invalidation demonstrated. Local UI identity must never authorise. Test both clients against the same contract and deployed minimum versions. |
| [Validation scripts](../scripts), including migrations, projections, auth, moderation, containment, feed, mobile, native, preview navigation and races | Reusable harnesses exist. Projection validation includes removals and stale reads. No Communities acceptance suite found. Run projection checks explicitly in addition to aggregate checks. |

Keep P0.1 clean install, drift, upgrade and restore first. P0.2 petition wording, unknown historical consent and receipts and P0.3 ballots and tallies remain authoritative. P0.4 SQL durability and reconciliation, P0.5 session isolation and P0.6 moderation/media gates must remain intact. Never bypass a disabled action by linking to it. No Communities work substitutes for launch evidence.

## 2. Navigation and journeys

Use portalHref, PORTAL_BASE, the portal root registry and existing middleware rewrites. All paths below are logical. Preserve /explore?view=communities as topic browsing, including bookmarks. Only switch the Participate link when browse is enabled. Keep the old topic link accessible under Discover. Reserve mine, request, manage and all static route words before allocating slugs. Globally unique canonical and retired slugs share one registry. After visibility checks, redirect old public GETs once to the current slug, preserving validated child routes. Never recycle names or redirect writes.

| Route | Views and components |
|---|---|
| /communities | CommunityDirectory, SearchAndFilters, CommunityCard, PlacePicker, DiscoveryReason. Discover, Near a chosen place, My communities and Recently created. Hide unavailable tabs. Filter by place, scope, category, membership and organisation type. |
| /communities/mine | Private MembershipList for joined, pending and separately followed. Sign in on demand. Never show on profiles. |
| /communities/request | RequestWizard, SimilarCommunities, RulesEditor, ResponsibilityCheck and Preview. Resume only the current account’s draft. |
| /communities/[slug] | CommunityHeader, JoinConfirm, Follow, Share, More, PinnedAnnouncements, CommunityFeed and CommunityPanel. Feed is default. |
| /communities/[slug]/events, /resources, /about | Shared EventList, reviewed ResourceList, About with rules, consenting moderator handles, labels and related public groups. No empty feature tabs. |
| /communities/[slug]/manage | Scoped dashboard with actual permitted counts for members, requests, linked content, cases and events. No directory. |
| /manage/requests, /manage/moderation, /manage/settings, /manage/history under the slug | RequestDecisions, ScopedCases, PolicyEditor, OwnershipTransfer and redacted AuditHistory. Direct entry repeats server permission checks. |

**Guest discovery.** No OTP for public reads. Search name, description, category, stable place and aliases. Ask users to choose between ambiguous areas using parent labels. Device location is optional, transient and requires explicit permission. Never infer residence. Start with transparent name order and recent creation with public ID tie-breaks. Offer new communities a separate recent view. No Trending until ranking is explainable and approved. Later show reasons such as a selected district or interest, with recent legitimate activity and health safeguards. Protect small communities from popularity bias. Exclude funding, raw flag counts, sensitive inferences and size-only ranking.

**Detail.** Card and header show icon, name, description, place, category, membership mode, provenance and verification status. Use safe default cover and icon. Labels distinguish Janark-managed, citizen-created and verified organisation. Verification is no endorsement. Suppress member counts initially. Later show delayed bands only above an approved minimum, with no exact totals in public DTOs. Buttons reflect Join, Request, Pending or Joined. Follow is independent. More includes report, mute, notification preferences, rules and leave as applicable. Share only canonical public URLs.

**Feed.** Reuse accessible cards and supported sorts. Filter All, Issues, Reports, Petitions, Votes, Discussions and Notices by effective type availability. Show proposal/ballot context under Votes, never individual Vote rows. Keep pins separate, deduplicate visible items, never boost global rank. Right rail contains rules, permitted moderator handles, upcoming events, resources and related communities. Compact mobile header, scrollable labelled tabs, secondary content in About. Hide Impact until independently verified outcomes exist.

**Return from OTP.** Store a short-lived, single-use intent containing a public community ID, action and allowlisted relative return path. No credentials or answers in URLs. On login reload session, eligibility, community and rule version. Show “Membership is private. Your posts are public under your Janark ID and may reveal your place or interests.” Ask again on first join or changed rules. Confirm explicitly before a single idempotent submit. Cancellation, account change and expiry discard the intent. Lost responses fetch current state or retry the same key. Never auto-join, auto-follow or auto-post.

**Request.** Support Janark provisioning and citizen applications in the MVP. Verify before draft creation. A requester has no authority until an independent reviewer approves the community and grants the initial owner role. Step 1 validates name, purpose, category, stable areas or explicit none and suggests similar names without automatic rejection. Step 2 sets membership, posting, allowed types and rules covering respect, harassment, personal information, impersonation, spam, unlawful content and evidence. Require responsibility acknowledgement. Step 3 previews public fields and records explicit confirmation against a specific draft revision. Reject party/candidate groups and unsupported institutional or government representation. Peaceful citizen organising for or against a policy, government decision or institution is eligible. Follow the same viewpoint-neutral review rules as Events. No custom uploads until the existing safe pipeline passes.

**States and accessibility.** Skeleton with busy label, useful empty state, retry with draft preserved, pending with cancel, restricted read-only notice, suspended unavailable to guests and appeal for affected users, archived read-only history. Distinguish outage from absence. Keyboard focus return, skip links, labelled controls, live result counts, contrast, reduced motion, 200% zoom, reflow at 320px, Indian-language shaping and long translated labels are acceptance criteria. Test WCAG 2.2 AA manually as well as automatically.

## 3. State machines

Every command checks expected revision, current session, scope, flags and transition inside the transaction. Record actor, reason, before/after, UTC time and policy version. Deny all unlisted transitions.

| Community transition | Authority and guard |
|---|---|
| draft → pending review | Verified requester or staff, complete confirmed version and idempotency receipt |
| pending review → changes requested → pending review | Independent reviewer gives reason, requester revises and reconfirms |
| pending review → active or rejected | Platform reviewer verifies purpose, owner, rules, conflicts and named coverage. Rejection gives reason and appeal. Staff-created groups use the same checks. |
| active → restricted | Platform decision or loss of coverage. Freeze contributions, approvals, invitations and new joins. Safe public reading only. |
| active or restricted → suspended | Platform safety action. Remove discovery, delivery, associations in feeds and public previews immediately. Preserve evidence. |
| restricted → active, suspended → restricted | Independent review, remediation and coverage check. No automatic restoration. |
| rejected → pending review | Successful appeal opens review, never automatic activation. |
| active or restricted → archived | Owner starts archival, platform confirms retention and safe read state. Preserve URLs and records. Archived is terminal. Suspended material stays suppressed through any retention process. |

Appeal is a separate case with submitted → assigned → upheld or overturned. Rejection and suspension remain effective during review. Reassign conflicted reviewers. Never let the original decision-maker approve their own reversal.

| Membership or following | Changes |
|---|---|
| none, left or eligible rejected | Confirm open join → active. Approval mode → pending. No sensitive questions, initially no free-text answers. |
| pending | Applicant cancels → cancelled. Independent scoped decision → active or rejected with reason. Recheck coverage and rules at approval. |
| rejected | Reapply under configured cooldown or appeal to a different reviewer. Successful appeal reopens review. Keep attempts separately. |
| active | Leave → left, immediately revoke community privileges. Platform-enforced restriction prevents rejoin bypass. Leaving never deletes public records. |
| final owner | Accept transfer atomically before demotion, or start archival and transfer custody to the platform in the same transaction as leaving. Never strand an active group or trap a departing owner. |
| following | off ↔ on, verified confirmation, no posting rights. Mute suppresses delivery. On leave ask explicitly whether to keep following, default off. |

Even when growth features are disabled, provide authenticated privacy exits through a separately reviewed account-control path for leave, cancel, unfollow and deletion. If writes are globally frozen, route to staffed restricted handling, never bypass the freeze.

## 4. Server permissions

| Action | Guest | Verified nonmember | Member | Moderator | Owner | Platform safety |
|---|---|---|---|---|---|---|
| Browse safe public records | yes | yes | yes | yes | yes | yes |
| Join, follow, report, request | sign in | self | self | self | self | own account only |
| Post or link canonical content | no | no | if allowed | if allowed | if allowed | no implicit posting |
| Review membership and local reports, pin or hide locally | no | no | no | assigned scope | only with moderator grant | audited intervention |
| Rules, settings, events, resources, moderator grants | no | no | no | no | scoped | enforce ceilings |
| Accepted transfer or start archival | no | no | no | no | yes | emergency custody |
| Verify, suspend, decide appeals, suppress globally | no | no | no | no | no | assigned reviewer |
| Member directory, ballot choices, private identity, editing others’ work | no | no | no | no | no | no community endpoint |

Community owners may approve or decline a proposed event link for their own group. Creating or changing the event itself requires the separate organiser permission. Removing one link cannot cancel an event. No administrator role. Owner and moderator duties are explicit grants. Managers receive only task-specific handles and opaque case references, no exports. No self-grants, self-review or decisions on criticism involving the reviewer’s organisation. Escalate those to platform safety. Platform policy always wins over role, local settings or client state.

## 5. Storage, migrations and contract

### Proposed SQLite model

Use opaque public IDs distinct from internal foreign keys. UTC timestamps and monotonic revisions on mutable entities. Foreign keys, checks and partial unique indexes belong in reviewed SQL with Prisma mappings and drift assertions. Restrict hard deletion of evidence.

| Record | Keys and invariants |
|---|---|
| Community, CommunitySlug | Unique publicId. Name, description, purpose, categoryKey, scope, visibility, provenance, verification state, membership mode, posting audience, lifecycle, current rule version, revision and timestamps. Normalised slug globally unique across aliases, one current per community. Public only. |
| Place, PlaceAlias, CommunityLocation | Stable source namespace and ID, level, parent, reviewed hierarchy, language and alias. Unique community/place pair. Require justification for multiple areas. None prohibits links. Validate parentage, avoid cycles, never auto-resolve ambiguous names. |
| CommunityPolicy, RuleVersion, AllowedType | Versioned shared category IDs and translated labels, allowed transitions, bounds and thresholds. Purpose is geographic, interest, resident association, institution/campus or initiative. Scope is independently national through state, district, city, ward, village, locality, residential or none. Membership is open or approval. Posting audience and content-type allowlist intersect platform permissions. Immutable rule text and versioned acknowledgements. |
| CommunityDraft, Application, Decision | Owner-scoped versioned draft separate from public community. Unique submitted draft revision. Retain decision, minimal reasons and appeal references. No public fields until approved. |
| Membership, MembershipRequest, RoleGrant, OwnershipTransfer | One membership per community and internal PhoneIdentity FK. Separate attempts with one pending per pair. Unique live grant per membership/role. One current owner for operational groups, accepted successor or platform custody. Compare-and-swap and database guards block last-owner removal, including simultaneous exits. |
| CommunityFollow, DeliveryPreference | One follow per identity/community. Independent mute and immediate/digest/off per event type. No profile join or public follower total. |
| CivicReference, ContentAssociation | Typed SQL reference resolves exactly one canonical Issue, CitizenReport, PublicDemand, Proposal, Notice or later canonical Discussion via nullable FKs with exactly-one check and per-type uniqueness. Unique community/reference. Include addedBy, state, reason, revision and optional pin expiry. No content snapshots, vote rows, tallies or duplicate evidence. |
| ModerationCase, Appeal, CommunityAudit | Extend ContentFlag and ReviewEvent workflow with scoped case mapping, priority, assignee, revision, deadlines, decision, reason, timestamps and appeal status. Record membership, roles, transfers, policy, visibility, links and moderation. Restrict raw actor references to authorised audit staff. |
| Event, EventCommunity, EventChange, Resource | Single shared event identity and history, title, organiser, start/end UTC and IANA zone, place or safe link, capacity and status. Unique event/community pair. No attendee contacts. Resource includes provenance, source URL, publication/review dates and maintainer. Label official only after verification. No uploads. |
| CommandReceipt, ProjectionJob, NotificationDelivery | Check WriteReceipt compatibility before reuse. Unique actor/operation/key plus request digest, safe result reference and expiry. Extend existing transaction outbox with isolated dispatch and revision fencing. Unique recipient/event/channel delivery, minimal payload. |

For content linking, resolve original public ID or existing public URL through a typed mapping. Preserve the original author handle, evidence, petition version and moderation state. A community may link an eligible public record without suggesting that the author joined. For initial publishing require the author’s confirmation. Existing signature, vote, report and engagement handlers retain their original target keys. Unlink or local hide changes only one association. A global restriction suppresses every surface. Never attach private intake reports or expose ballot selections. Missing or ambiguous ownership blocks linking until reviewed.

### Migration and rollback sequence

1. For isolated work after plan approval, capture a new baseline and freeze the proposed contract. Reconcile actual history against [SQLite upgrade instructions](sqlite-upgrade.md). Inventory schema, FKs, triggers, orphan references and migration hashes. Stop on unexplained drift.
2. Test reviewed additive migrations on empty SQLite and disposable synthetic upgrades from supported baselines. Create registries and constraints first, then private tables in their phase. No startup sync, resets, destructive repair or seeded production records. Preserve previous migrations. No guessed backfill.
3. Assert integrity, FK checks, stable public IDs, counts, consent unknowns, tally equality, profile triggers and old URL resolution. Rehearse failure midway and compatibility with feature-off binaries. Separately require operator evidence of recoverability under the existing release process.
4. Deploy schema before compatible readers, outbox consumers before producers, flags last. Ensure old workers cannot consume new events. Do not expose staff drafts. Initial public population requires reviewed real communities with named coverage.
5. Roll back by disabling the affected feature, stopping its new producers, suppressing derived visibility and retaining private rows, decisions and jobs. Keep compatible consumers or quarantine jobs. Prefer forward repair. Restore only under the approved recovery plan with later committed writes reconciled. No destructive down migration.

### Read and projection safety

- In one SQLite transaction commit command receipt, business change, audit and projection intent. No network call under the write lock. Use a separate delivery lane or compatible partitioned dispatcher to prevent Communities from delaying January civic writes. Never send membership, follow, draft, moderation detail or account identity into public Mongo or search.
- Use an entity revision and effect-specific checkpoint. Re-read current SQL state, conditionally upsert by stable public ID, apply tombstones and ignore older revisions. Preserve tombstone watermarks after deletion. Never replay trend, notification or engagement side effects during reconciliation.
- Treat search and Mongo as candidate IDs only. Batch-check SQL visibility, platform holds, active community, association and type permissions before returning cards, counts, facets, autocomplete, previews or notifications. No shared caches for viewer state. Purge derived copies on restriction. If SQL cannot confirm, return unavailable without stale content.
- During index outages use bounded SQL search over normalised public fields and reviewed aliases with parameter binding, stable ordering and query limits. Avoid unbounded regex. During Mongo downtime serve only SQL-resolvable records. Surface partial availability. Disable affected types instead of fabricating completeness.
- Compare revision, public ID and deletion sets on a schedule. Repair missing, stale and orphaned projections. Rebuild to a shadow index from a consistent SQL snapshot, replay later events, verify parity, then switch. Alert on oldest queue age, retries, drift, unresolved removals and dead letters. Never log search terms or membership identities.

### Proposed HTTP and OpenAPI contract

Logical API base /api/communities, independent of the portal prefix. Public reads return an allowlisted DTO and separate authenticated private state. All mutation IDs below are public opaque IDs. Existing API routes stay unchanged. Publish versioned schemas and fixtures before building clients. This contract is proposed, not a claim of existing OpenAPI coverage.

| Method and relative path | Contract |
|---|---|
| GET / | q, placeId, category, scope, membership, organisationType, sort, cursor, limit. Public only. Proposed default 20, maximum 50. Return items, nextCursor and availability. |
| GET /by-slug/{slug}, /{id}/feed | Safe header, canonical slug, enabled tabs, rule summary. Feed accepts type and reviewed sort, returns pins separately and references existing public cards. |
| GET /mine, /{id}/me | Session required, private no-store. Own membership, pending action, current rule acknowledgement, independent follow and permitted commands only. |
| POST /{id}/join, /{id}/cancel, /{id}/leave | Join includes confirmed rule version and explicit confirmation. Return active or pending with request reference. Recheck current policy. |
| PUT or DELETE /{id}/follow, PUT /{id}/preferences | Idempotent desired state. No implied membership. |
| POST /drafts, PATCH /drafts/{draftId}, POST /drafts/{draftId}/submit | Account-scoped, expected revision, structured validation, duplicate suggestions and responsibility confirmation. Submission yields a private application reference. |
| POST /{id}/associations, DELETE /{id}/associations/{linkId} | Typed canonical public reference, no copied content. Authorise community and source independently. Removal retains the canonical record. |
| GET /{id}/manage/{section}, POST /{id}/requests/{requestId}/decision | Closed section allowlist, scoped fields, expected revision and reason. Managers cannot list the membership table. |
| PATCH /{id}/settings, POST /{id}/rules, /{id}/roles, /{id}/transfers, /{id}/transfers/{transferId}/accept, /{id}/transitions | Typed commands, no arbitrary role or lifecycle updates. Independently authorise approval, transfer acceptance, staffing and policy checks. |
| POST /api/flags, POST /{id}/cases/{caseId}/decision, POST /appeals | Extend target validation and resolve scope server-side. Appeals use a private decision reference. Generic receipt excludes reporter and reviewer keys. |
| GET /{id}/events and /{id}/resources | Public eligible items only. Events reads delegate to the shared event query with communityId. Link proposals and decisions use the [Events contract](events-assessment.md#5-http-contract). Resource commands under /{id}/resources with review history. |

Example public fields are publicId, slug, name, summary, categoryKey, scope, displayPlaces, provenance, verification, membershipMode, icon and allowedTypes. Omit member totals until approved. Never spread ORM documents or include internal IDs, hashes, hints, sessions, reviewer IDs or hidden topic counts. Manager responses include only current task handles and case references. Never expose account lookup endpoints.

Cursors are opaque and bound to filter, order, visibility scope and snapshot. Use a stable sort key plus public ID, invalidate changed scopes and recheck visibility on each page. No offset guesses or exact hidden counts. Start chronological for associations until other sort keys have stable snapshots. Public reads do not initiate OTP.

Use Idempotency-Key on commands, If-Match or expectedRevision for changes. Same caller, operation, target and body replay one safe receipt after reauthorisation. Different payload with same key returns 409 KEY_REUSED. Unique constraints protect retries after expiry. On timeout re-read status before retry. Return 200 existing, 201 created or 202 pending. Preserve existing string error compatibility with code, fieldErrors and retryAfterSeconds where appropriate. Define 400 INVALID_INPUT, 401 VERIFY_REQUIRED, 403 NOT_ALLOWED, 404 NOT_FOUND for inaccessible objects, 409 STATE_CHANGED, 412 RULES_CHANGED, 429 RATE_LIMITED with Retry-After, 503 CAPABILITY_OFF or UNAVAILABLE. Localise through shared copy, never send raw exception text.

## 6. Operational controls and staffing

### Flags

Use the [shared development, internal and public switches](communities-events-delivery.md#environment-and-activation) after approval. The conditions below govern public access. Test these same decisions with simulated coverage in isolation. Default every key off in every environment. Effective permission requires fresh recognised policy, approved client support, platform capabilities, community state, role, type and resource eligibility. Reject unknown versions, missing keys, expired settings or unsupported clients on the server. Return effective capability booleans, policy version and expiry through the existing capabilities contract. Mobile and web discard expired positive grants, clear affected cached screens and refetch after resume or account change. Test old clients calling APIs directly.

| Independent switches | Required conditions |
|---|---|
| browse, discoverySearch | Safe public reads, staffed complaint intake, SQL visibility checks. SQL fallback when search service fails. |
| moderation, management | Platform flags and moderation enabled, trained coverage, access logging and appeal route. Keep incident controls independent of public browse. |
| membership, approvals, follow | Auth, publicWrites, rate controls and moderation. Require approvals for approval-required groups and platform follows for follow. |
| posting, associations, pins | Membership and moderation for member posts, plus publishing or the original type gate as applicable. Staff-curated read-only links require separate reviewed provisioning. Pins never enable publication. |
| requests, ownership | Auth, publicWrites, moderation, conflict screening, staff capacity and verified transfer procedure. |
| eventLinks, resources, announcements, notifications | eventLinks requires Events browse and Events communityLinks. Standalone Events never checks a Communities flag. Separate switches per delivery channel. Publishing checks and independent media gates. No files while upload or delivery safety is unapproved. |
| invitations, unlisted, private, impact, recommendations, trending | Remain off through initial phases. Separate access, ranking and outcome reviews. No implied grant from a community setting. |

### Threats and privacy controls

| Threat | Control and verification |
|---|---|
| Membership inference from profiles, search, small counts, telemetry or caches | No member search, membership analytics, public joins, active timestamps, exposed lists or viewer fields in public caches. Suppress counts and profile links to groups. Test cross-account cache reuse, logs, facets and error differences. Explain that public posts can still reveal interests. |
| Session confusion, CSRF and cross-community access | Re-resolve authenticated session on every write. Same-origin and CSRF checks for browser mutations, reviewed native authentication and no blanket missing-origin exemption. Bind every child lookup to its parent. Reject expired, revoked, replayed or mismatched credentials. Clear drafts and queued actions on logout. |
| XSS, unsafe links, impersonation, party capture | Render plain text, enforce length and Unicode rules, escape output, allow reviewed HTTPS destinations, reject credential-bearing and executable links. No server fetching of arbitrary previews, document uploads or new media path. Verify organisation authority and expire unsupported labels. |
| Raids, spam, malicious flagging and retaliation | Rate-limit by action, account, community and privacy-conscious network bucket. Separate join, submit, posting and complaint budgets. Queue suspicious bursts for review. No automatic truth, suppression or rank from flag volume. Route reviewer conflicts outside the organisation. |
| Identity leakage through drafts, exports or deletion | Separate private DTOs and restricted audit storage. Proposed retention for approval: unsent drafts 30 days inactive, return intents 10 minutes, command receipts 7 days, rejected answers never collected. Set decision, appeal, audit, backups and legal-hold periods with the operator before writes. On deletion revoke grants, sessions and queued delivery, transfer custody, remove private links where permitted and preserve required public evidence with reviewed pseudonymisation. Rehearse against existing identity triggers. |
| Stale notifications | Session-private inbox for decisions, announcements, followed updates, events and moderation. Immediate, digest or off. Recheck permission, mute, membership, current moderation and canonical target before enqueue and send. Dedupe by recipient/event/channel, cancel stale jobs. Generic lock-screen text with no group, identity, decision or location. Reauthorise deep links. |

### People and escalation

For public activation only, name a trained primary and backup per covered shift, an independent platform appeals reviewer, and an engineering incident contact. Separate conflicted roles across cases. This is a coverage requirement, not a claim that staffing exists. During development use synthetic actors and local review queues. Internal trials need a named tester for escalation. Public participation requires tested scoped tools. Require platform access to review harmful group pages before public browse. No activation without a live escalation path.

- Proposed triage targets for operator approval are immediate paging and 15-minute acknowledgement for imminent harm or exposed identity, four staffed hours for coordinated abuse or impersonation, two working days for routine decisions and seven days for appeals. Do not promise these publicly without coverage.
- Estimate staffed hours from observed cases by priority × handling minutes, plus appeals, language support, handover and leave. Limit onboarding to measured capacity. Review backlog age, reversals, staff conflicts and incident drills weekly. No fabricated volume assumptions.
- Missing coverage triggers restricted mode, reassignment and an alert. If safe public review cannot be maintained, suppress public access until platform coverage returns. Never auto-promote a member. Keep leaving, safety escalation and evidence preservation available.

## 7. Delivery backlog and verification

All C tickets below are functional MVP scope. Work can overlap according to the [shared sequence](communities-events-delivery.md). Every change has a separate exposure switch or depends on a disabled parent. Rollback preserves records, decisions and old URLs.

| Ticket and owner | Deliverable | Done when | Reversal |
|---|---|---|---|
| C1 · DB + platform | Community registry, stable slug aliases, reviewed places, policy, rules, audit, Janark-managed creation | Synthetic staff provisioning observes approval and unique slug checks. Upgrade leaves CommunityShare unchanged | Keep schema dormant |
| C2 · API + clients | Directory, filters, search, detail, About, selected place, recent, direct links | Guest reads succeed without OTP. Restricted content is excluded and ambiguous places require selection | Disable browse and retain topic browser |
| C3 · Trust + product | Citizen drafts, three-step request, duplicate suggestions, changes, manual approval, rejection and appeal | Concurrent submissions create one application. Only approved transitions create an owner and activate a page | Freeze new intake, preserve case history |
| C4 · Identity + clients | Open and approval membership, decisions, explicit confirmation, leave, follow, private Mine | Race-safe transitions, reapplication, last-owner custody, independent follow and no profile exposure | Pause joins and follows, preserve exits |
| C5 · Safety + platform | Owner and moderator console, settings, versioned rules, assignment, transfer, reports, local hide, pins and platform escalation | No self-elevation, conflicted decisions or cross-group access. Global holds override local choices | Freeze tools, platform takes custody |
| C6 · Content + clients | Member posting via canonical composers, links, typed feeds, filters, pagination and isolated pins | At least one enabled SQL-backed type works end to end in development. Require resolver and negative tests per additional type. Sharing never multiplies evidence or counts | Disable posting or individual content type |
| C7 · Both modules | Community Events tab, proposal, local approval, unlink and original event navigation | Same public event ID in two groups and standalone. Either module can be disabled without breaking the other | Disable the bridge only |

**Representative end-to-end path.** A verified citizen saves a request, responds to requested changes and is manually approved. The new owner assigns a moderator. Another verified user requests membership, is approved and links an eligible canonical post. A moderator hides that link locally after a report. The original remains accessible unless independently restricted. An organiser proposes a public event, the owner approves its association, and the member leaves without removing the post or changing any registration.

**Deferred.** Invitations, private/unlisted access, automated recommendations, impact, advanced ranking, attachments, general resource libraries, scheduled announcements and push/digest delivery. A private decisions view and essential status history are in scope. Keep future UI absent while disabled. Historical Mongo-only discussions need their own SQL authority decision before inclusion.

### Acceptance test register

Use synthetic fixtures only in disposable isolated stores, simulated OTP and notification transports, and controlled dependency failures. Never use real people or published demo records. Each test records revision, policy, client versions, fixture version, observed result and cleanup. Require passing evidence per phase, including negative tests for excluded features.

| Test | Required assertions |
|---|---|
| A01 Guest and interrupted OTP | Browse and deep link without verification. Interrupt and resume on all clients. No write before second confirmation. Cancellation, account swap, expired intent and repeated callback cannot join. |
| A02 Concurrency | Simultaneous joins yield one membership and one decision event. Duplicate submission yields one application and at most one community. Different body with reused key conflicts. Crash after commit returns original receipt. |
| A03 Privacy | Recursively allowlist public, personal and manager DTOs. Check search, metadata, HTML, logs, exports, caches, notifications and profiles for phones, hashes, internal IDs, session data, hidden member lists and sensitive answers. |
| A04 Permissions | Exercise every matrix cell against same and other communities. Reject forged roles, off-scope case IDs, conflicting reviewers, concurrent final-owner removal and ownership transfer to an ineligible identity. |
| A05 Canonical records | Link one record into two groups. Vote or sign once, retry from the other. Check canonical counts, receipt, author, evidence and signed version. Unlink one without global changes. Never reveal ballot choices. |
| A06 Visibility | Suspend while caches are warm, unpublish during pagination, restrict canonical records during notification delivery. Check old slug, autocomplete, feed, search, previews, direct URLs and cached mobile screens. Stale projections cannot resurrect content. |
| A07 Capability hierarchy | Toggle each switch independently, stale client settings, unknown policy, platform shutdown and direct API calls. Check original report, petition, vote, media and complaint gates. |
| A08 Projection recovery | Stop Mongo before commit, crash between delivery and acknowledgement, reorder retries, delete sources, simulate poisoned jobs, then reconcile twice. No lost SQL writes, duplicate rankings or January queue starvation. |
| A09 Location and discovery | Ambiguous aliases, multiple areas, no-place groups, denied device location, multilingual search, recently created groups, cursor ties and changed filters. No inferred residency or size-only ranking. |
| A10 Moderation and exits | Pending cancel/approve race, rejected reapply, different appeal reviewer, loss of moderator, abusive flags, self-interest, leave, archival, deletion and retention expiry. |
| A11 Client and accessibility | Same positive and error fixtures on web, Android and iOS. Test old builds, offline resume, 320px to desktop, text scaling, keyboard only, screen readers including TalkBack and VoiceOver, reduced motion and Indian-language layouts. |
| A12 Release rehearsal | Validate clean and historical synthetic upgrades, old-reader compatibility, feature reversal, backups and replay. Re-run existing P0 suites and compare public IDs, integrity, consent and tallies. |

### Status at handoff

Revision 2 changes planning documents only. The earlier isolated draft schema fragment, candidate SQL and disabled policy in post-launch/communities are unapproved inputs to review. They are outside the active migration chain, cover only part of the proposal and must not be applied as the MVP. No Communities acceptance run or production-readiness claim. See [blockers by stage](communities-events-delivery.md#readiness-decisions).
