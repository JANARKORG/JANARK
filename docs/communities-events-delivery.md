# Communities and Events · joint delivery decision

> **Current implementation record** · The proposal below was approved for isolated development. [Local integration, test results and remaining blockers](../post-launch/README.md) supersede its original handoff status. Public activation remains disabled.


30 December 2026 · Proposed for approval · [Communities](communities-assessment.md) · [Events](events-assessment.md) · [Existing release gates](improvement-plan.md)

**Approve development separately from activation.** After approval, start two independent workstreams against a small shared contract. Both can reach a functional internal MVP before public release is considered. Neither workstream changes the January scope, dates, P0 gates, deployment artefacts or sign-off requirements. No new headcount or production services are prerequisites for local work.

## Readiness decisions

| Stage | Genuine blockers | Evidence to proceed |
|---|---|---|
| Development | Approval of this revision, isolated workspace and synthetic stores, baseline and stable shared ID/error conventions for integrating work | Demonstrate no January migration discovery, production credentials, public flags or deployment effects. Start UI and contract fixtures while schema details are reviewed. No live moderation rota required. |
| Internal testing | Separate test deployment, enforced tester allowlist including guest simulations behind a private perimeter, synthetic accounts, reviewed test migrations, no external notifications or production analytics, tester escalation contact | Trace enabled and disabled paths, permissions and privacy checks. Exercise each module alone before integration. Internal approval never opens public access. |
| Public release | Existing January safety requirements unchanged. Per-capability release review, real policy and identity isolation, supported client evidence, moderation and appeal coverage, retention and deletion, accessibility, incident response, backup/restore, security and privacy checks | Release owner signs each audience and capability explicitly. Publishing requires live safety and reporting. Registration requires separate privacy sign-off. Missing evidence keeps affected features off. |
| Deferred enhancements | Private communities, invitations, advanced ranking, impact scoring, recurring events, automated referrals, push/digests and expanded uploads | Separate justification and review. None blocks functional MVP development. |

No automatic promotion between stages. Existing January NO-GO evidence is independent of the ability to develop in isolation. Keep production development switches unavailable even to privileged users. An internal reviewer can cover synthetic cases. Public moderation needs measured coverage, backup and escalation proportionate to volume and risk.

## Shared contract

| Shared dependency | Minimal implementation | Independent fallback |
|---|---|---|
| Identity and capability | Existing OTP, session, public anonymity ID, approved organisation provenance, scoped server decisions and feature manifest adapter | Guest synthetic reads do not need real OTP. Fake transports only in isolated tests. |
| Place and discovery | Stable area ID, source, level, parent, translated alias and chosen-place filter. Separate versioned community categories and event formats in shared policy | Manual selection, bounded SQL and explicit no-place. No GPS or external engine required. |
| Canonical references | Shared typed resolver for public issue, report and petition IDs, later additional allowed types. Validate visibility in SQL at read time | Disable unsupported types individually. No Mongo-only discussion linking until authoritative. |
| Moderation | Extend existing complaint and review services, private assignments, scoped permissions, reasons, independent appeals and audit | Synthetic review actors for development. No public publication without real coverage. |
| UX and contract | Portal-root routing, navy/ivory theme, accessible components, typed OpenAPI fixtures shared by TS/Kotlin/Swift | Develop clients separately using fixtures. No new router, auth stack, analytics or dependency required. |
| Delivery and engagement | Reuse canonical engagement targets. Personal status lives in Mine. Use existing outbox patterns only for approved derived effects | No mandatory Mongo, push, counters or new messaging platform. No registration or membership used for ranking. |

**HTTP conventions.** /api/communities and /api/events have separate resource policies. A public GET returns an allowlisted object or items and nextCursor. Opaque cursors bind filters, sort and visibility, with stable public ID tie-breakers and proposed limits 20 default, 50 max. Reauthorise before rendering. No private response in shared caches. Existing public detail URLs remain valid.

For writes, require fresh session, same-origin and CSRF protections or reviewed native authentication, actor and object scope, platform and local flags, validated fields and rate limits. Use Idempotency-Key plus expectedRevision for changes. Match WriteReceipt actor, operation, requestId and fingerprint. Bind resource and payload. Recheck authority before replay, reject altered bodies, never cache a private response. Commit receipt, decision, audit and any approved outbox intent atomically. Do not perform network requests in the write transaction.

Return 200 for current state, 201 for creation and 202 for pending review. Errors preserve error text plus stable code and optional fieldErrors. Handle 400 invalid input, 401 verification, 403 forbidden, 404 inaccessible, 409 conflict, 412 stale rules, 429 with Retry-After and 503 disabled/unavailable. OpenAPI and generated/validated client fixtures are deliverables, not existing guarantees. Reject unknown fields on writes. Default unsupported capabilities off.

## Environment and activation

Propose a versioned sibling policy with independent development, internal and public maps. Keep production defaults false. Server deployment identity selects exactly one map. No client-supplied environment, URL override, implicit fallback to development or inheritance from internal. Validate policy version, issuance, expiry and supported keys. Unknown, stale, malformed or absent grants deny access. Do not inject new keys into the strict January feature resolver.

- Communities switches cover browse, discoverySearch, requests, membership, approvals, follow, posting, associations, moderation, management, ownership, pins and eventLinks.
- Events switches cover browse, search, submissions, review, publication, updates, registration, records, communityLinks, outcomes and notifications. Sensitive registration requires an additional reviewed grant and is off by default.
- Effective access requires the applicable platform grant, environment grant, module capability, actor authority and current resource eligibility. Preserve existing global write, auth, moderation, media and individual civic type stops. Reject direct API and old-client attempts. Never rely on hidden buttons.
- The bridge requires both browse switches and both link switches. A disabled bridge omits community information from event responses and hides the community tab. Explicitly scoped requests fail closed. Never convert a scoped request into a global listing.
- Separate pause controls for creation and withdrawal, cancellation, leave, safety suppression and complaints. No bypass of a platform-wide freeze. Retain staffed safety handling during a freeze.

## Unified sequence

Rows indicate dependencies, not release dates. Work within a row may proceed in parallel. Do not wait for a whole module to finish.

| Increment | Communities | Events | Dependency and exit |
|---|---|---|---|
| S0 · contract | Scope, membership and lifecycle fixtures | Schedule, source and privacy fixtures | Module-specific work starts together. Agree IDs, errors, policy boundary and disabled behaviour. |
| S1 · independent registries | C1 registry, staff provisioning, aliases and rules | E1 event registry, organiser and schedule revisions | Only common identity/place conventions. Test each installation without the other. |
| S2 · discovery | C2 directory, detail and chosen-place search | E2 standalone directory, detail and Volunteer | Each needs only its own registry. Existing Explore URLs still work. |
| S3 · governance | C3 requests and C5 review, rules and owner tools | E3 organiser drafts, publication, report and appeal | Shared moderation adapter. Separate review queues by target and scope. No membership prerequisite for event creation. |
| S4 · actions | C4 membership, Mine and follow. C6 posting and original records | E4 lifecycle, E5 optional registration, E6 civic references | Build actions independently. Only C6 and E6 require canonical resolution. Enable posting only after membership and moderation tests. |
| B1 · optional association | C7 community tab and link approval | B1 proposal and shared event detail | Can begin once both registries and scoped decision contracts exist. No dependency on registration, recommendations or completed membership UX. |
| S5 · evidence | Community-specific rollout decision | Event-specific rollout decision | Run A01–A12 and event tests in isolated environments. Review bridge separately. No automatic public enablement. |

**Functional MVP exit.** A citizen application can be reviewed manually, a new owner can configure rules and delegate moderation, members can join by either mode, leave, follow, manage their own list, post and report canonical content. An independent organiser can publish through review, update, postpone or cancel and record a sourced outcome. A permitted registration can be withdrawn. One event can appear in two communities with independent approvals. Neither standalone product depends on the bridge being publicly enabled.

## Migrations and reversal

1. After approval, use a separate development branch or worktree with disposable SQLite databases, local Mongo only for approved projection tests and synthetic clients. Keep candidate SQL outside January migration discovery. The current isolated draft in post-launch/communities is partial. Reconcile it with this design before any use. Do not install it automatically.
2. Add shared references once. Separate additive Communities and Events migrations with no cross-module mandatory FK. The bridge migration alone requires both. Exercise clean install, upgrade from the January baseline, each module individually, both orders in disposable fixtures, and a single deterministic ordered chain for eventual deployment. No automatic conversion of hashtags, CommunityShare rows or notices.
3. Verify referential integrity, constraints, historical public IDs, profile triggers, signed wording, ballots, evidence and old-client URL compatibility. Review migration SQL, restore rehearsal and schema drift. No destructive sync, startup mutation, demo seeds or production test data.
4. SQLite is authoritative. Begin SQL-only. For approved projections deploy compatible isolated consumers first. Existing globally ordered queue accepts limited source kinds. Prevent new jobs from stalling civic writes or being consumed by old workers. Re-read SQL, fence by revision, retain tombstones and reconcile duplicate, missing and reordered deliveries. Never project private activity. Suppress restricted items before all presentation.
5. Disable affected exposure before rollback, revert navigation, stop new writes, drain or quarantine derived work, keep decisions, receipts and history. Disable the bridge without deleting events. Preserve safe cancellation notices, complaint handling and authorised exits. Repair forward.

## Combined acceptance and approval record

Test all-off, Communities-only, Events-only, both with bridge off, and both with bridge on across all three environments. Simulate policy expiry, old clients, account changes, resubmission, concurrent decisions, stale caches and suspended sources. A hidden group cannot leak through an event, a suspended event disappears from every group, and removing one link never deletes a public source. Assert no membership or registration identifiers in telemetry, notifications or projections. Verify the January baseline separately.

For each increment record revision, policy, fixtures, checks run, failures, deferred items, rollback evidence and approver. No implementation tests were run for this documentation revision.

**Approval requested:** authorise S0 and incremental isolated development of both MVPs under these boundaries. Internal deployment, public exposure, migrations against existing databases and changes to January gates are outside this approval.
