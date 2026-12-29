# Janark web preview QA · 29 Dec 2026

**Decision — hold public rollout pending the high-priority retests.** A failed request can tell citizens that no petitions or votes exist, invite duplicate submissions or leave a page loading indefinitely. The strongest flow is author attribution. Every sampled post resolved to the expected author.

## Test conditions

Local working tree based on 9435b86 with uncommitted changes. Next development server on localhost:3000, isolated preview SQLite and MongoDB, 12 fictional authors and 24 posts. All browser interactions used guest sessions. Playwright Chromium desktop 1440×900 and touch emulation 320×740 and 390×740. Paths below are relative to /unreleased except /api. No real SMS, public publishing, live ballots or database reset. Scripted tests used disposable fixtures. Browser visits can create local telemetry.

## Highest priority — recover from service failures

Reproduce in Playwright by intercepting only the specified request before navigation. Run once with a JSON error body and once with an empty body. Return 503 both times. Restore the request and retry without reloading. Ensure the interception fired. These are simulated failures, not evidence of a current backend outage.

| ID | Page and intercepted API | JSON error observed | Empty response observed |
|---|---|---|---|
| H1 | /reports · /api/reports | No reports yet, with invitation to post | Uncaught JSON exception and still loading at 8 s |
| H2 | /petitions · /api/demands | No petitions yet, with invitation to start one | Uncaught JSON exception and still loading at 8 s |
| H3 | /vote · /api/proposals | No open votes yet | Same false empty result |
| H4 | /voices · /api/voices | No profiles match that search | Same false search result |
| H5 | /feed · /api/feed | No discussions yet | Both load error and invitation to start first discussion |
| H6 | Home · /api/feed | Unavailable plus Nothing trending yet | Load error plus Nothing trending yet |
| H7 | /memes · /api/memes | Unavailable | Raw browser JSON parsing exception shown to visitor |
| Control | /u/jn-demo0002 · /api/profiles/jn-demo0002 | Temporarily unavailable with retry | Same. A separate one-shot failure on jn-demo0001 recovered after Try again |

**Implementation and acceptance.** Start with apps/web/src/app/{reports,petitions,vote,feed}/page.tsx and components/HomeTrending.tsx. Check HTTP status before decoding, validate the expected collection and handle aborted requests separately. Clear busy state in finally for the active request. Only display an empty state after a valid successful empty response. On a refresh failure retain previous results with an explicit stale warning. On initial failure offer retry, preserve filters and announce the error. Suppress parse details. Verify 200 with empty array, 200 malformed, 401, 429, 503 JSON, blank 503, timeout and successful retry. Also verify a slow previous response cannot replace newer search results.

## Interaction and data defects

| ID | Priority | Steps and actual result | Acceptance test |
|---|---|---|---|
| A1 | High | Open home Filter at 390 px. Focus stays outside the aria-modal dialog and the next Tab still lands outside. Escape closes it. | Focus the first meaningful control, keep Tab and Shift+Tab inside, make background inert, restore trigger focus on close. Test keyboard and screen reader. |
| A2 | Medium | Focus All on home and press Right. Focus remains on All. axe flags aria-required-children because Filter is inside the tablist. | In HomeTrending.tsx move Filter outside. Implement roving focus, arrow keys, Home/End and associated panels, or use ordinary pressed buttons. |
| A3 | Medium | axe reports unnamed selects on /reports (type and level), /petitions (level), /vote (format), at both widths tested. | Associate visible labels with all four controls. Verify names remain meaningful after selection. |
| D1 | Medium | /reports shows city-level records, but the level menu omits City and Town. API accepts both. | Generate the menu from supported levels. City should return the three city fixtures. Add town coverage. |
| D2 | Medium | Open each of three votes signed out. /api/votes/me?proposalId=… returns 400 on every width, nine requests total. VoteForm.tsx requests prior votes before session resolution. | Skip guest lookup. Use 401 for missing session and 400 for missing ID. Verify a signed-in returning voter's choice survives reload and a failed lookup is visibly unknown. |
| D3 | Medium | GET /api/feed?limit=-1 returns 23 of 24 records. Zero and abc return 24, 1.5 returns one. The ranked path uses negative slice indexes. | Centralize positive integer validation in app/api/feed/route.ts before selecting storage. Reject invalid values consistently or document one clamp policy. Check 1, 80, 81 and fallback parity. |
| D4 | Medium | /feed and /explore show a Discussions heading and discussion-specific creation CTA while listing reports and other types. /explore redirects by design. | Name the mixed list Community feed or request type=discussion and show only the three discussions. Match loading and empty labels. |
| A4 | Medium | On 320 px home, Votes, Discussions and Filter start beyond the right edge. Discussions and Filter also start offscreen at 360 and 390. Horizontal scrolling exists. | Keep Filter visible separately, signal further tabs, scroll selected tab into view. Verify at 320–390 and 200% zoom. |
| A5 | Low | Home has 48 article elements for 24 posts, including 24 nested articles. This is semantic duplication, not proof of duplicate visible cards. | Give each post one article landmark. Check screen-reader article navigation. |
| R1 | Low | Direct /share returns 404 at all three widths. /share/new and individual shares work. No broken inbound link established. | Decide whether to redirect to the share filter or leave the collection URL unsupported. Test any published links. |
| R2 | Low | /p/jnk-261229-zzz-9999 shows 404 content inside two main landmarks with HTTP 200. Streamed responses can explain the status. | Use one main landmark, helpful recovery navigation and verify no indexing of missing content. Verify status separately in production build. |

## What passed and what was measured

- 42 route inputs × 3 widths = 126 navigation samples. Home, feed, voices, explore, login, settings, dashboard, issues, petitions, reports, memes, notice, vote, share, two new forms, valid and missing profiles, and all 24 post pages. 123 final HTTP 200 responses and three direct /share 404s. A 200 alone is not a pass. Two cold detail routes were still loading at 850 ms on all widths and rendered in the follow-up.
- All 24 unique feed records had expected author links on their detail pages. All 24 public ID URLs resolved in Chromium to the corresponding feed destination with matching author. All 12 profile APIs reported two posts. Missing well-formed profile gave 404 and invalid syntax gave 400. Profile link audit previously returned zero failures.
- All five home tabs changed URL and content. The four narrower tabs each produced three post cards. No horizontally offscreen tab controls measured at 640, 768, 1024, 1280 or 1440 px. The mobile Filter control remains reachable by scrolling.
- Search rain returned four posts. A nonsense query returned zero. Pune and Kerala returned five each. New sort was chronological descending. These are observations, not a complete search relevance or geography oracle.
- Guest Follow opened the phone verification prompt. Guest auth/me returned 401. Login and six creation surfaces opened (petition, vote, report, meme, share, discussion). No submission or OTP delivery tested in-browser.
- 36 automated axe scans over 18 route inputs at 320 and 1440 using WCAG 2.0/2.1 A and AA tags. Findings A2 and A3. Manual focus checks identified A1. Automated scans do not establish conformance.
- Web typecheck passed. ESLint exited successfully with 57 warnings including unused bindings and state updates inside effects. No claim of a clean lint run.
- Ten tests passed, zero skipped across auth, moderation, feed, projections and containment. Coverage includes OTP contention and expiry, reviewer access and attachment holds, malformed tags and legacy SQLite, durable receipts and Mongo replay, invalid ballots, production config, signature locking and rollback, unknown history, tally denominators and voting windows.

## Repeat the checks

Use the existing isolated preview or run npm run dev:preview in Janark. From a second terminal run the following commands. Use a cached compatible MongoDB binary for the projection fixture where available.

```sh
npm run typecheck
npm run lint
npm run audit:profiles -- data/preview/preview.db
for suite in auth moderation feed projections containment
do
  npm run "validate:$suite" || exit 1
done
```

Example browser reproduction from the repository root with the preview running. Change the path and endpoint together using the matrix above. The assertion should fail on the affected revision and pass after adding recovery.

```js
// Run with node --input-type=module
import { chromium } from "playwright";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 740 } });
  await page.route("**/api/reports*", route => route.fulfill({
    status: 503, contentType: "application/json", body: ""
  }), { times: 1 });
  await page.goto("http://localhost:3000/unreleased/reports");
  await page.getByRole("button", { name: /try again|retry/i }).click({ timeout: 8000 });
  await page.getByText("The bench is in the sun by lunchtime").first().waitFor();
} finally {
  await browser.close();
}
```

## Remaining acceptance scenarios — unexecuted

| Area | Setup and action | Required result |
|---|---|---|
| Identity | Two browser contexts, sign out A and sign in B, back navigation, expired session mid-edit | No A-only data, drafts, votes or follows visible to B |
| Publishing | Submit each format twice during slow network, refresh, edit, delete | One durable record per intent. Feed, profile and detail converge. Old links recover safely |
| Consent | Open petition on two devices, change wording then sign stale tab | Require review of new wording. Original receipt and unknown history stay intact |
| Ballots | Cross close boundary during submit, duplicate click, change eligibility, reopen | One eligible result, accurate denominator, actionable rejection and no invented choice |
| Media | Rotate phone, large portrait photo, missing thumbnail, upload interrupted, moderation hold | No layout jump or broken placeholder. Held originals unavailable from direct URLs |
| Discovery | Rapid city changes, mixed scripts, long IDs, punctuation, no matches, back and forward | Latest query wins, URL and chips agree, results survive navigation |
| Resilience | Disconnect isolated Mongo during writes then replay, offline to online, repeated refresh | Durable SQL acknowledged once, degraded status visible, no duplicate projection |
| Accessibility | Safari with VoiceOver, Android TalkBack, desktop keyboard, zoom and high contrast | Labels, focus order, modal return, touch targets and reading order remain usable |
| Scale | Disposable dataset with 1,000 posts and long threads, cold and warm navigation | Measure latency and request counts, verify pagination without omissions or duplicates |
| Release | Production build in staging, native Android and iOS clients, deep links and account parity | Repeat critical flows on devices. Record app versions, API contract and evidence before sign-off |

No production performance, native parity, external search service, full authenticated journey or live recovery claim is implied.

## Follow-up QA · 29 Dec 2026 · after the compact About change

This run adds partial coverage of the identity, media, discovery and accessibility scenarios above. It does not replace the remaining device or release tests.

### Additional confirmed defects

| ID | Priority | Reproduction and observation | Required outcome |
|---|---|---|---|
| H8 | High | On home, delay the Petitions response, select Reports, then release Petitions. The URL and active tab still say Reports while petition cards replace report cards. | Only the current request may commit data, counts, errors or loading state. |
| H9 | High | Reports, delay the search for bench, enter zzznomatch, then release the original result. The Pune bench report reappears under zzznomatch. | The latest query alone determines visible records. |
| H10 | High | Petitions, repeat with screen followed by zzznomatch. The shelter petition replaces the correct empty result. | Apply the same request ownership rule to typing, level selection and live filters. |
| A6 | Medium | At 320 CSS px wide the Log in button ends at x=332.06, clipping about 12 px. No header control exceeded the right edge in the other nine measured widths. | Adjust small-screen spacing or move secondary links into the menu. Keep the whole login target visible at 320 px. |
| M1 | Medium | Force a 404 on each upload in Chromium at 390 px. All three community share detail pages retain a failed image with natural width zero and rendered width 358. All three meme detail pages show the branded fallback and Image unavailable. | Apply the meme fallback in apps/web/src/app/share/[id]/page.tsx. Keep the caption accessible and avoid repeated failed loads. |
| D5 | Medium | Open /unreleased/voices?page=9999. The 12-profile fixture shows Page 9999 of 1 with first-page content. | Use the server-normalized page for the URL, pager, buttons and displayed records. Test 0, negative, malformed and beyond-last page numbers. |
| D6 | Medium | Search zzznomatch in Reports, Petitions or Votes on a healthy server. All three claim no records exist and invite first submissions. | Distinguish no matches from no published records. Offer Clear search and keep the current query visible. |

### Repeatable regression test

With the fictional preview running, execute `node scripts/validate-preview-races.mjs` from Janark on Node 24. This separate Playwright suite is intentionally outside the default checks. It holds the first actual read until the current result is visible and the older result absent, then releases it and checks again. All three tests failed on the final assertion with “Stale result replaced the newest search”. The same defects appeared separately with a 1.8 s delay. Fix by cancelling superseded requests and checking a request sequence before every state update, including catch and finally. Rerun until all three pass and repeat with a late error.

### Passing checks and product decisions

- The header displayed abt. with accessible name About at 320, 360, 375, 390, 414, 640, 768 and 1023 px. It displayed About at 1024 and 1280. Clicking the compact link opened /unreleased/about. Back restored the Reports filter.
- Home reload retained Reports. Navigating Voices → home → Petitions → Reports then Back returned to Voices. Forward restored Reports. The implementation replaces tab history entries. Confirm whether individual tab changes should be navigable.
- Reports, Petitions and Votes lost the search value after reload. Decide whether these filters should be bookmarkable. Voices uses an explicit submit action. Exact ID, uppercase and surrounding spaces all returned the expected single profile. Nonsense and जन returned no matches. Clearing and submitting restored 12. No matching non-Latin profile was present.
- npm run validate:drafts passed guest handoff, pending receipt recovery after refresh, cross-tab account switch and logout cleanup using mocked auth and report responses. Real OTP delivery and authenticated publishing remain untested.
- npm run validate:capabilities passed both tests for invalid configuration, narrowed feature access and paused handlers. No production settings changed.

## Third pass · voter privacy, truthful confirmation and draft loss

**Block release on V1.** A shared browser can display the previous account's ballot choice after the header has switched to another identity or logged out. This was a browser-state reproduction using synthetic responses. No real account, SMS or ballot write was used. There is no evidence from this test that the backend returned another user's record.

### Reproduction and acceptance

Run `node scripts/validate-preview-vote-ui.mjs` with the fictional preview on localhost:3000. Chromium loads the actual vote screen and intercepts session reads, personal ballot reads and all writes. All three assertions failed as expected on the audited revision. Keep these tests separate from the default suite until the fixture is available in CI.

| ID | Priority | Evidence | Required retest |
|---|---|---|---|
| V1 | Blocker | Load the shade pilot vote as synthetic A with Strongly Support selected. Change session via a second tab to B with no prior choice. The header shows B but the original page shows A's selection. Repeat with logout and the same selection remains beside a logged-out header. Reload clears it in both cases. | In VoteForm.tsx invalidate personal state when session verification starts or identity changes. Clear prior choice, input, submitted state, errors and pending request key. Abort or ignore late reads and submissions from the previous identity. Require verified ownership before rendering personal state. Retest A → B, A → guest, delayed A response, same account re-login and browser back/forward cache. |
| V2 | High | Select an option and intercept the vote POST with HTTP 200 and an empty JSON object. The UI announces a saved vote. The real route normally sends ok=true. This test checks a malformed response, not a failed database commit. | Require a valid success payload. On ambiguous responses show confirmation pending, preserve the request key and reconcile against the current account before retry. Test missing ok, ok=false, 204, timeout after commit and replay. |
| V3 | High | Simulate blank 503 responses on the public ballot and prior-vote reads. An open vote displays Voting is paused pending review. | Keep voting disabled when status is unknown. Distinguish service failure from an actual review state. Offer retry and restore the correct voting window. |
| C1 | Medium | Simulate blank 503 on comments and engagement for report, petition and vote detail pages. Each simultaneously reports Comments temporarily unavailable and No comments yet. The report fixture has a thread. | Only assert no comments after a successful empty read. Retry without duplicating the thread or clearing a typed reply. |
| F1 | High | On /memes/new enter a title, click Save draft, wait 1.3 seconds and reload. No stored title and blank field after reload. CreateMemeComposer supplies an empty save callback. | Persist scoped text drafts or remove the misleading action. Tell users whether the image must be selected again. |
| F2 | High | On report, petition, vote and share composers type First, wait one second, replace with Second and immediately reload. All four restore First. With 1.15 seconds before reload all four restore Third correctly. | Flush changes on lifecycle boundaries where safe. Indicate unsaved edits until persisted. Retest reload, route change and browser backgrounding without restoring a draft across accounts. |
| F3 | High | Simulate QuotaExceededError on sessionStorage writes in the report composer. Type text, wait for autosave and click Save draft. Nothing persisted and no failure warning appeared. | Show an accessible persistent warning, retain input, allow copy and retry. Never report success until storage succeeds. |
| F4 | Medium | Chromium reported React hydration mismatches on composer navigation and reload. Report trace showed a server session-check paragraph replaced by a client composer div during hydration. | Make first render deterministic. Test cold and warm navigation with fast and delayed auth, including production build. No production failure inferred. |

### Additional coverage and limits

- The discussion body did not persist after a 1.15-second wait and reload. This is a product gap to review, not a broken save promise. The fixture had no explicit discussion draft action.
- A blank 503 from auth/me kept the report composer gated with Retry visible after 6.5 seconds. A failed signature status request showed a verification error. No signing or real identity changes were attempted.
- npm run validate:telemetry passed 40 checks in a temporary fixture, including private field removal, paste text exclusion, interaction persistence and visitor-link checks. This does not assess external analytics providers.
- Still outstanding: real two-device sessions, interrupted uploads, authenticated submission and replay in staging, slow in-flight account changes, native clients, screen readers, large datasets and production rendering. The earlier remaining-scenarios table continues to apply except where explicitly tested above.

## Fourth pass · attachment replacement, sharing and geographic filters

**Six additional findings.** Two high and four medium. The upload cases concern the selected attachment before publishing. No permanent deletion of server files was observed. Mocked requests did not send files or messages to anyone.

### Confirmed defects

| ID | Priority | Steps and observation | Acceptance |
|---|---|---|---|
| M2 | High | In /memes/new attach a successful upload, then replace it. HTTP 503 preserved the original. HTTP 200 with {} silently removed it. MediaAttach.tsx passes an empty string to onChange when url is missing. | Validate the replacement URL before changing state. Preserve the old attachment and explain the failure. Retry with the same file, malformed JSON, null, empty URL and blank 204. |
| M3 | High | Hold /api/upload pending. Switch to Paste link and enter a new image URL. Release the earlier successful upload. The input disappears and the old file becomes the preview. | Cancel or invalidate earlier requests on replacement, removal and mode change. Ensure a late response cannot change the media selected for publication. |
| S1 | Medium | Deny clipboard writes on the home feed. Share → Copy link closes the menu and removes the URL needed for manual copy. The standalone vote panel displays the URL correctly. | Keep an accessible, selectable link visible until dismissed. Move focus to it and announce the failure. |
| S2 | Medium | On the vote panel deny clipboard writes and select Stories. The UI states Link copied even after the write rejects. SocialShare.tsx sets a success message unconditionally. | Only announce a successful write after it resolves. Offer manual copy on denial. Treat popup blocking separately. |
| S3 | Medium | At 320×740 open Share on each of eight representative home cards. Copy link runs from x=127 to 349, 29 px beyond the viewport. The trigger advertises a menu but no menu role was exposed. | Check popup boundaries, flip alignment near edges, support keyboard dismissal and return focus. Use consistent disclosure or menu semantics. |
| D7 | Medium | Open /unreleased?type=report&city=Pune. One report matches but the Reports badge shows 3 and All shows 24. Even Kerala plus Pune returns zero matches while badges still show global counts. | Compute category totals within active non-type filters or label totals as global. Check combined geography, tag, query and zero-result cases. |

### Reproduction and positive controls

Run `node scripts/validate-preview-media.mjs` with the local fictional preview on port 3000. All five tests for M2–M3 and S1–S3 reached their intended assertions and failed on this revision. Playwright uses a synthetic account for uploads, serves existing preview art, intercepts non-GET requests, blocks external requests and substitutes clipboard and popup behavior. The test expects the current preview dataset. It does not measure server upload durability or actual third-party delivery.

- Copied links from all 24 cards in Chromium. All 24 were distinct. Each opened the expected canonical route and contained the profile link matching the source card author. Bare vote and anonymous profile paths redirected to their portal pages.
- Aborted transfer, 413, 401 and 503 all re-enabled the meme file input, retained the typed title and allowed a successful retry. Blank HTTP error bodies produced the same generic Upload failed message. Test useful size and reauthentication guidance with real API responses in staging.
- Thirteen API filter combinations included case variants, unknown city, conflicting city and state, country, tag, content type and text. Pune and pune each returned five Pune posts. Kerala and kerala each returned five Kochi posts. Kerala plus Pune returned zero. Kerala plus Kochi returned five. A rain query in Kerala returned three. Unknown city returned zero. Country India returned 12. Do not infer geography for missing country fields without a product rule.
- The bare /feed?q=rain link redirected with the query intact, but the Discussions page fetched the unfiltered feed. Confirm whether this route should accept search parameters or redirect to the home search. No inbound search link dependency established.

### Outstanding coverage

Recheck media replacement on native clients, backgrounding and session changes, real upload size boundaries, delayed upload completion during publication, actual OS clipboard permissions, external app handoff and screen-reader announcement of share status. Existing test gaps from earlier passes remain unless explicitly covered.
