# Janark Events · architecture and MVP proposal

> **Current implementation record** · The proposal below was approved for isolated development. [Local integration, test results and remaining blockers](../post-launch/README.md) supersede its original handoff status. Public activation remains disabled.


30 December 2026 · Working tree based on d8803d2 · Awaiting approval

**Events has its own routes, lifecycle, organiser, moderation, audience and release switches.** An event works with zero communities. Associations optionally place the same public record in one or several approved communities. Neither registration nor organisation requires joining a community. See the [shared delivery plan](communities-events-delivery.md) and [Communities design](communities-assessment.md).

## 1. Repository assessment

| Evidence inspected | Reuse and gap |
|---|---|
| [Product](product.md), [January plan](improvement-plan.md), [issues](issues.md) | Keep public reading free, OTP for actions and public anonymity IDs. Preview checks do not establish operational safety. No January task is replaced. |
| [Portal menu](../apps/web/src/lib/portal-nav.ts), [Explore](../apps/web/src/app/explore/page.tsx), [notice endpoint](../apps/web/src/app/api/notices/route.ts) | Events and Volunteer currently match words in up to 50 recent notices. No reliable schedule, place, provenance, registration or cancellation. Keep the existing query URLs and notice IDs. Do not infer events or attendees from notices. |
| [Schema](../prisma/schema.prisma), [migration history](../prisma/migrations) | SocialShareEvent, ReviewEvent, VisitEvent and InteractionEvent record actions. None is a civic gathering. CommunityShare is a post. No event registry, participant ledger, organisation verification or stable venue hierarchy found. Reuse WriteReceipt’s actor/operation/requestId key after checking replay behaviour. |
| [Feed](../apps/web/src/app/api/feed/route.ts), [engagement](../apps/web/src/lib/engage.ts), [services](../apps/web/src/lib/services.ts), [outbox](../apps/web/src/lib/outbox.ts) | Existing Mongo candidates and SQL fallback vary by content type. Engagement targets exclude events. Enqueue supports report, petition and proposal. Do not model registration as a like, vote, comment, feed copy or new trend. SQLite directory and detail reads suffice for MVP. |
| [Search decision](adr/0002-search-index.md), [paths](../apps/web/src/lib/paths.ts), [shell](../apps/web/src/components/PortalShell.tsx) | Reuse existing query conventions, bounded SQL fallback, portal helpers and responsive rails. No additional search engine. A public event index requires explicit review and suppression checks. |
| [OTP](../apps/web/src/lib/otp.ts), [sessions](../apps/web/src/lib/session.ts), [identity](../apps/web/src/lib/identity.ts), [origin](../apps/web/src/lib/origin.ts), [anti-bot](../apps/web/src/lib/anti-bot.ts) | Reuse verified sessions and mutation guards. Resolve authority server-side, return only a public organiser handle or approved organisation. Verification establishes phone access. It cannot certify residency, identity claims or legitimacy. |
| [Moderation policy](../config/policy/moderation.v1.json), [flags](../apps/web/src/app/api/flags/route.ts), [capabilities](../apps/web/src/lib/capabilities.ts) | Extend supported complaint targets and reviewer projections without changing the engagement allowlist merely to accept a report. Reuse ContentFlag, ReviewEvent, ReviewAccess, case assignment and appeals. Existing feature manifest is strict. Stage new namespace independently. |
| [Visit telemetry](../apps/web/src/components/VisitTelemetry.tsx), [interaction tracking](../apps/web/src/lib/track-client.ts) | Paths, referrers, page history and links can associate a visitor with a cause. Exclude event journeys and inbound links before collection. Review proxies, server logs, analytics ingestion, shared previews and outbound referrers too. |
| Android JanarkApi.kt, SessionStore.kt and JanarkNav.kt. iOS APIClient.swift, SessionStore.swift and Routes.swift | No equivalent Events contract found. Use existing network/session layers, native navigation and shared schema fixtures. No new authorisation via client state. |
| [Validators](../scripts) | Reuse migration, auth, moderation, containment, telemetry, projection, native and browser test patterns. No demonstrated event privacy or cancellation coverage. |

## 2. Participation and neutrality

Use one versioned shared category catalogue with translatable labels. Allow one primary format and optional cause tags. Do not infer a participant’s beliefs from either. Format and subject are independent of risk assessment.

| Format family | Explicitly supported examples |
|---|---|
| Peaceful collective action | Peaceful protests and demonstrations, dharnas, satyagraha, marches, public rallies, candlelight vigils and peaceful labour strikes |
| Citizen organising | Citizen-led movements, public accountability gatherings, human rights and social justice initiatives, environmental movements |
| Deliberation | Public hearings and consultations, Gram Sabha and ward meetings, community and RWA meetings, infrastructure and development discussions |
| Community service and learning | Volunteering, social welfare, public health and safety initiatives, civic education, cultural and heritage activities |

**Decision rule.** Janark is non-partisan. Citizens may peacefully support, oppose, criticise or demand changes to any government policy, institution or civic decision. Apply identical standards across parties, governments, causes and ideologies. An organiser mentioning an elected representative or demanding accountability is insufficient grounds for rejection. Assess actual conduct, provenance and purpose. Exclude party campaigning, electoral promotion, solicitation of votes and candidate fundraising. Distinguish a civic demand addressed to a candidate from an appeal to elect the candidate. Neither donations nor complaint volume confer influence.

| Review example | Proposed handling |
|---|---|
| Peaceful gathering supporting a transport policy and a separate march opposing it | Both eligible. Use the same public safety, provenance and privacy review. |
| A sit-in demands an official’s resignation or a strike demands labour protections | Eligible on those facts. Avoid an automatic “political” refusal. |
| A meeting solicits election votes or collects funds for a candidate | Reject the campaign activity with an evidenced reason and appeal option. |
| A hearing claims official status with an unconfirmed source | Hold the official claim for review. Offer accurate citizen-led attribution if appropriate. Do not infer endorsement. |
| A listing publishes a private home address or targets individuals with threats | Withhold the unsafe material, route to safety review and allow correction independent of viewpoint. |

No keyword classifier decides legitimacy. Use neutral reason codes for platform decisions, human review for sensitive or disputed submissions, written reasons and independent appeals. Reviewers disclose conflicts and recuse. A permission claim is information about a source, never a Janark licence or legal determination. Do not universally require proof of permission. Missing or disputed information triggers contextual review where relevant.

## 3. Journeys, routes and UI

Use the existing portal root helpers. Add events to the route registry only in the approved implementation. Preserve /explore?view=events and its Volunteer query as notice browsing. Add a link to the new directory when enabled. With Events off, keep the previous destination. Avoid synthetic listings, calendars with invented dates, sponsored slots and popularity leaderboards.

| Logical route | Components and journey |
|---|---|
| /events | EventDirectory, DateRange, ChosenPlace, CategoryFilters and EventCard. Upcoming and Volunteer views, optional past/outcome filter, name and purpose search. Order by time then public ID. Keep location manual. |
| /events/mine | Session-private organiser drafts, review decisions and upcoming registrations in separate panels. No public activity or attendance history. |
| /events/new | EventWizard with account-scoped draft, review summary, explicit public-field preview, organiser declaration and idempotent submission. |
| /events/[publicId] | EventHeader, StatusBanner, date/time with timezone, public place, organiser provenance, purpose and demands, relevant authorities, linked records, ClaimPanel, SafetyAndAccess, Advisories, Updates, Outcomes, Share, Report and optional Register. Stable URL through renames. |
| /events/[publicId]/manage | OrganiserEditor, revision comparison, source correction, community proposals, postponement, cancellation, update and outcome history. No attendee list. |
| Existing moderation workspace | Event review, risk context, source checks, corrections, appeals and urgent suppression. Scope access server-side. |
| /communities/[slug]/events | Shared EventDirectory scoped to approved links. Opens the original event. Hide when the bridge is off or no eligible content exists. |

**Guest.** Read published events without OTP, including safety updates, time and clearly labelled disputed information. Share the canonical link without account, registration or community parameters. Empty, loading, error, unavailable, postponed, cancelled and completed states must differ. On small screens show changes and accessibility information before optional actions. Use existing Lora/Inter, theme tokens, icon wrappers and focus patterns. No countdown pressure or inferred proximity.

**Organiser.** Verify, choose category and purpose, describe demands and authorities, select public area or safe link and provide times. Enter guidelines, accessibility, safety, permission claim if applicable, and optional canonical references. Preview exactly what becomes public. Request community links separately. Submit for manual review. Receive reasons, edit a new revision or appeal. Publication works with zero links. Never allow an unverified government or institution claim. An approved organisation identity requires a separately verified representation mandate.

**Participant.** Registration is optional per event and separate from browsing. After login, restore only the action intent, reload the event and ask again. Explain “Registration saves your place. It does not indicate political affiliation, endorsement, attendance or support for every demand.” Confirm once. Show only the person’s own current state. Allow withdrawal without contacting the organiser. Do not store check-ins. Sensitive events default to informational listings with registration off. Any exception needs a separate privacy review. No public participation counts in the MVP, including aggregate API fields.

**Changes.** Show an immediate visible cancellation or postponement banner even while a replacement schedule is under review. Stop registration and invalidate stale reminders atomically. Show the previous and proposed schedule distinctly. Require reconfirmation for material schedule or public location changes. Provide in-app status on refresh without requiring push infrastructure. Organiser claims of results are attributed and dated. Distinguish documented outcomes from unverified statements and never infer success from registrations.

## 4. State, data and permissions

### State machines

- Editorial revision: draft → pending review → changes requested → pending review, or pending review → approved / rejected. Only an independent platform decision publishes an approved revision. Rejection can be appealed. Keep the previous safe revision visible during non-critical edits. Remove unsafe fields or suppress the whole listing immediately.
- Schedule: scheduled → postponed → scheduled after reviewed replacement, scheduled or postponed → cancelled, scheduled → completed after the end time. Cancellation is terminal. Completion does not prove attendance or impact. Prevent registration after start even if a background transition lags.
- Enforcement: visible → restricted or suspended → restored by independent review or archived. Hide suspended listings from all public surfaces. Keep safe cancellation information where allowed. Preserve evidence under restricted access. Never restore a cancelled schedule by undoing a moderation restriction.
- Registration: absent → registered → withdrawn. A material revision marks existing entries reconfirmation-required, with a disclosed hold deadline. Reconfirm within capacity or release the hold on expiry. Cancellation closes entries. Reject stale confirmations against a new revision.
- EventCommunity: proposed by organiser → accepted or declined per community. Either authorised side may unlink. A new proposal after removal requires fresh acceptance. Association never confers event-edit rights.

### Proposed additive SQLite tables

| Entity | Minimal fields and checks |
|---|---|
| CivicEvent | Internal PK, unique publicId, private organiser FK to PhoneIdentity, optional approved organisation reference, schedule state, enforcement state, risk classification, current approved revision, version and timestamps. No community FK. |
| EventRevision | Unique event/version, review state, title, category, purpose, public demands, relevant public authorities, public organiser label and provenance, start/end UTC, IANA zone, reviewed public area or safe URL, optional capacity, registration mode, participation guidelines, accessibility and safety. Require end after start, valid zone, positive capacity if set and bounded text. Never collect a private venue. |
| EventSource | Revision FK, kind permission/notification/advisory/outcome, claim status, attribution, public source URL, publication and last checked dates, verification status and reviewer reference kept private. Claim values include not applicable, unknown, submitted, acknowledged, granted, denied and withdrawn. Verification is separately unverified, source checked, disputed or expired. Never equate acknowledgement with approval. |
| EventUpdate | Event FK, monotonic revision, type, effective time, public summary, previous/new schedule where applicable, linked public evidence, documented outcome and optional follow-up action/date. Append changes. Moderate unsafe history on reads. |
| EventRecord | Unique event/canonical reference pair for issues, eligible public reports and petitions. Use the same typed SQL resolver as Communities. Recheck restrictions on every read. |
| EventRegistration | Private event/account unique pair, current status, confirmed revision, optional hold expiry and expiry for deletion. Atomic capacity check and guarded upsert. No contacts, location, affiliation, attendance log or participant export. |
| EventCommunity | Separate optional bridge migration after both registries exist. Unique event/community pair, decision state, revision and audit references. No source duplication. |
| Reused records | WriteReceipt, scoped ContentFlag, ReviewEvent, ReviewAccess, shared audit, appeal and delivery mechanisms. Store private reviewer reasons separately from public update text. |

Avoid redundant private fields in drafts, logs and outbox payloads. Proposed default: delete withdrawn registration links promptly, expire unsubmitted drafts after 30 idle days and remove registration identity links within seven days of cancellation or end. Approve exact retention and backup expiry before real registration. Purge related receipts, queued messages and identifiers on the same schedule. Resolve owner transfer or cancellation on organiser account deletion. Preserve necessary civic history with reviewed pseudonymisation.

### Permissions

| Action | Allowed actor | Explicit limit |
|---|---|---|
| Browse and share | Guest or verified user | Approved safe public fields only |
| Draft, submit, report, register or withdraw | Verified account | Own object only, applicable flags and eligibility |
| Edit, update, postpone, cancel, propose a link | Authorised organiser | Own event only. Cannot self-approve or see participants |
| Approve or remove a group link | Scoped owner or explicitly delegated moderator | Own community only. No global cancellation or editing |
| Publish, verify claims, restrict, restore, resolve appeals | Assigned platform reviewer | Independent of organiser, audited, conflict-free. No participant directory |
| Issue delivery or enforce capacity | Restricted server operation | Recheck event, recipient and permissions. Never expose account keys to clients |

## 5. HTTP contract

Use /api/events outside the portal prefix. Apply the [shared HTTP rules](communities-events-delivery.md#shared-contract). Static routes take precedence over public IDs.

| Request | Result and guard |
|---|---|
| GET / | q, from, to, placeId, category, status, optional communityId, cursor, limit. Return items and nextCursor. Reject unavailable community filtering without silently broadening results. |
| GET /{publicId} | Allowlisted published revision, public organiser provenance, sourced claims and advisories, eligible linked records, approved visible communities, safe updates and registration availability. Omit risk tags, internal IDs, participant totals and identity. |
| GET /mine and /{publicId}/me | Authenticated, private no-store. Return own upcoming registrations, own drafts and authorised commands only. |
| POST /drafts, PATCH /drafts/{draftId}, POST /drafts/{draftId}/submit | Validate and confirm revision. Return opaque draft or application reference. No pending public URL exposure. |
| POST /{publicId}/revisions, /{publicId}/updates | Organiser-only typed proposals including correction, advisory, outcome and follow-up. Public data changes require review. |
| POST /{publicId}/postpone or /cancel | Authorised urgent status change, reason code and safe server-generated banner immediately. Review free text separately. |
| PUT or DELETE /{publicId}/registration | Server derives account. Confirm current revision, validate capacity and availability atomically. Return own state only. No guest writes, bulk registration, attendance or roster route. |
| POST /{publicId}/communities, POST /{publicId}/communities/{communityId}/decision, DELETE /{publicId}/communities/{communityId} | Dual-gated bridge. Never accept a manager’s self-asserted scope. Removal affects only this pair. |
| POST /api/flags, POST /{publicId}/decisions, POST /appeals | Shared complaint intake and case service. Staff-only decision with expected revision and audited reason. Independent appeal. |

Proposed errors include EVENT_CHANGED, REGISTRATION_CLOSED, CAPACITY_REACHED, REVIEW_REQUIRED and CLAIM_DISPUTED. Do not include participant names or precise private counts in errors. Use a generic unavailability response for hidden objects. Public response example shapes are defined by field names, with no invented listings.

### Privacy and operational gates

- No facial recognition, continuous tracking, political profiling, location history or inferred interests. Keep event searches, detail paths, clicks, affiliation guesses and registration actions out of visit telemetry, logs, analytics, search suggestions and personalised recommendations. Use generic page titles for private views, a no-referrer policy, no tracking pixels and no third-party maps. Audit browser history risks and disclose that public URLs can reveal interests.
- Do not expose participant lists, registration history, exact capacity remaining, waitlist lengths, membership, unique invite links or private locations. Use the coarsest reviewed public meeting information. Reject or redact contacts, personal identifiers and unsafe directions in all text, URLs, advisory sources and previous revisions. No document uploads.
- Optional registration stays off for sensitive events unless separately approved. Availability can leak small groups even without a count. Suppress granular capacity signals, rate-limit probes and avoid public status changes driven by individual sign-ups. No automatic registration from follows, memberships or notifications.
- Use the existing authentication and review path. Apply role checks, independent review, throttling, origin protection, output escaping and safe link checks. Do not fetch arbitrary organiser URLs. Treat government claims and advisories as sourced statements with review dates. Route contested claims to review. Restrict based on a documented safety or policy reason rather than criticism or report volume.
- Keep notification delivery optional. Use generic lock-screen text, explicit preferences and fresh authority checks. Cancel queued reminders when dates change. No event previews in an unapproved Mongo projection. If delivery is unavailable, keep current schedule and cancellation status readable in SQL.
- Before public publishing, name a duty reviewer, escalation backup and independent appeal path. Rehearse urgent cancellation, false official claims, targeted harassment, doxxing and outages. Pause intake if coverage fails. Preserve safety notices and authenticated withdrawal within platform controls.

## 6. Incremental delivery and acceptance

Apply the [migration and rollback sequence](communities-events-delivery.md#migrations-and-reversal). E1–E6 do not depend on a community table. Synthetic data only. Each row is a testable change.

| Ticket | Deliverable and acceptance | Rollback |
|---|---|---|
| E1 · DB + API | Standalone registry, categories, source records and revisions. Clean install and upgrade without Communities. Reject invalid zones, impossible ranges and duplicate revisions | Leave tables dormant |
| E2 · clients | Directory, filters, detail, Volunteer, safety banner and safe source rendering. Guest reads without OTP. Preserve existing notice URLs | Restore original navigation |
| E3 · trust + product | Verified draft, update, manual review, refusal, claim correction, report and appeal. Prevent self-review and duplicate submit | Stop new submissions and hold pending work |
| E4 · organiser | Postpone, reschedule, cancel, advisories, documented outcomes and follow-up. Race two edits and ensure cancelled events cannot reopen | Keep urgent stop controls and safe notices |
| E5 · privacy + identity | Optional registration, withdrawal, expiry, account-switch isolation. Two users race for last slot, one succeeds. Retry returns same state. No organiser roster | Close registration and retain withdrawals |
| E6 · content | Link existing public issues, reports and petitions. Restriction purges previews, old links and derived results without changing original counts | Hide associations |
| B1 · shared | Approve links to two groups independently, decline a third, remove one, suspend another. One public event remains and no new registrations appear | Disable only the bridge |

**Additional release tests**

1. Mirror peaceful pro-policy and anti-policy submissions with identical evidence across different governments. Expect equivalent decisions. Distinguish a peaceful labour strike, political criticism and a candidate fundraiser. Mass reports alone never suspend.
2. Try a disputed permit, unverified official organiser, outdated advisory and notice acknowledgement. Verify accurate labels, no automatic ban for missing evidence and no false official claim.
3. Check all public and privileged DTOs, search, history, caches, referrers, local storage, logs, analytics, accessibility labels and notifications for private data. Check direct calls with flags off and stale clients. No registration implies attendance or endorsement.
4. Interrupt OTP, resume and require confirmation. Replay, change account, revoke the session and race registration against cancellation. A remaining registration cannot outlive its deletion deadline.
5. Test UTC conversion, offset changes, ambiguous times, relocated venues and missed reminders. Recheck visibility after Mongo outage and duplicate projection delivery. SQL-only paths must still work.
6. Compare web, Android and iOS contract fixtures, keyboard navigation, zoom, TalkBack, VoiceOver, reduced motion, long Indian-language content, offline recovery and old-client fallback.

**Deferred:** ticketing, payments, attendance tracking, recurring schedules, waitlists, group invitations, automatic source verification, new push infrastructure and advanced recommendations. Participant surveillance and political profiling are prohibited, not future enhancements.

Assessment only. No implementation or acceptance tests executed in this revision.
