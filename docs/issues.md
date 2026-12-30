# Janark issues

**30 Dec 2026 · 39 findings addressed in the local web preview · Staging sign-off pending**

Checked items passed the original local reproduction or the documented alternative below. The impact descriptions preserve the original failures. This is a web preview retest against the working tree based on 9435b86. It does not certify production user data, native clients or physical devices.

| Priority | Addressed locally | Release verification |
|---|---:|---|
| [P0 · Blocker](#p0-blocker) | 1 | Repeat with real sessions on a shared device. |
| [P1 · High](#p1-high) | 18 | Verify actual upload services, signed-in voting, drafts and service recovery in staging. |
| [P2 · Medium](#p2-medium) | 17 | Check mobile browsers, screen readers and real clipboard permissions. |
| [P3 · Low](#p3-low) | 3 | Review streamed missing-page status against deployment requirements. |

### Blocker and high-priority retest · 30 Dec

All 19 original blocker and high findings have local regression coverage. The first vote run exposed a stale header selector after the account menu redesign and a genuine session hydration mismatch. The updated test verifies the current profile link and still asserts that no previous selection survives. The verified-session run also caught a comment editor hydration mismatch. Both components now wait for hydration before exposing session-specific UI.

Latest local results across seven Chromium suites were 16 vote, 16 recovery, 3 race, 6 media, 1 layout, 5 navigation and 1 comment case passing. The separate two-account test used real local HTTP sessions with synthetic development OTPs, one browser context, two tabs and an actual ballot replay. It passed after logout, account change and reload. No production identity or external SMS was used. Provider, staging, physical device and assistive technology checks remain open.

### P1 follow-up · 30 Dec

All 18 P1 findings have local fixes. The second pass found additional edge cases behind the original checked items.

- **V2, V3** — Uncertain vote changes must reconcile against the actual selected choice. An older saved vote cannot confirm a replacement. A missing replay flag, a 5xx response or a timeout keeps the submission unconfirmed. Tests cover retry with the same request key and recovery after a lost response.
- **M2, M3** — Changing attachment mode cancels any pending paste or upload. Malformed replacement responses preserve the last valid attachment. The meme composer explains that unfinished files need reattachment.
- **F1–F3** — Scoped drafts preserve text and attached media references. A storage failure remains visible until a successful save. No raw file bytes are saved.
- **H1–H10** — Required row fields are checked before rendering. The recovery suite exercises malformed rows on all seven list surfaces. The reports refresh test confirms that HTTP 429 preserves the filter and prior records with an explicit stale warning.
- **A1** — The original one-step keyboard check missed reverse navigation at the first control. Tab now wraps from last to first, Shift+Tab wraps in reverse, and Escape returns focus. Verified in Chromium, including 200% CSS zoom. A real screen-reader check is outstanding.

### Retest evidence and choices

- **V1–V3, D2** — 16 browser checks passed with simulated identities and writes. They cover cross-tab switch, logout, late responses, a simulated cached-page restore, malformed receipts, replay, guest status and outage recovery.
- **H1–H10, D6** — All seven list surfaces recovered after blank and JSON 503s and invalid success envelopes. Only the latest query can update the view. Three delayed-response regressions passed. A successful search with no matches offers Clear search.
- **F1–F4** — Six composers kept edits across immediate reload, simulated pagehide and navigation away and back. The quota test retained the text and displayed a warning until a successful retry. Guest handoff, receipt recovery, account switch and logout passed. Six creation routes loaded in the local production build with simulated auth, including a delayed response. No composer hydration error recurred. Meme drafts store text and media references, not file bytes.
- **M1–M3, S1–S3** — All three missing share images displayed the branded fallback. The six media checks passed, including malformed replacement responses, a delayed upload, denied clipboard access and popup bounds. Stories verification waits for the vote form to finish loading. File responses, clipboard and external actions were simulated.
- **A1–A6** — The native dialog held focus and returned it on Escape. The category controls are pressed buttons. Filter stayed visible and the active category scrolled into view at narrow widths and simulated 200% CSS zoom. No header control exceeded the viewport in seven width checks. Home had 24 article landmarks for 24 posts. Eight targeted axe scans of home, reports, petitions and votes at 320 and 1440 px found no violations in the selected WCAG A/AA rules. Screen-reader checks remain manual.
- **D1, D3–D5, D7** — Report filters share the supported levels with the API. City and Town queries passed. Feed limits outside integer 1–80 return 400 before choosing storage. The mixed list is named Community feed. Voices normalized 9999, 0, negative, fractional and malformed page values. Filtered home views suppress global badges and show the number of matching posts currently displayed. This is a visible result count, not a complete paginated total.
- **C1** — Report, petition and vote pages showed a single comment error and recovered on Retry.
- **R1, R2** — The share collection redirects to the three community posts. A missing public ID rendered one accessible main landmark, a recovery link and noindex in a local production build. Next.js still streamed HTTP 200 and retained a hidden framework placeholder. This closes the navigation and accessible landmark issue only. An HTTP-level 404 is not implemented.
- **Engineering checks** — Web typecheck, production build, draft isolation and SQLite fallback passed. ESLint reported 47 warnings and no errors. Build warnings remain for middleware migration and broad output tracing in local object storage.

Priorities map to severity in the [four-pass QA report](qa-preview-2026-12-29.md). IDs match that report. These priorities describe defects in the local web preview and are separate from roadmap numbering. Routes are relative to `/unreleased` unless already prefixed or under `/api`.

### Regression checks

Run these from Janark against the isolated fictional preview started with `npm run dev:preview`. The seven preview suites cover 48 test cases. Use the individual acceptance criteria for cases outside their coverage.

| Cases | Command |
|---|---|
| Search links, category history, discussion drafts and hashtags | `node scripts/validate-preview-navigation.mjs` |
| V1, V2, V3, D2 | `node scripts/validate-preview-vote-ui.mjs` |
| Comment drafts, avatars, reply failure and identity | `node scripts/validate-preview-comment-ui.mjs` |
| H1–H7, F1–F3, A3, D1, D6, Pulse retry | `node scripts/validate-preview-recovery.mjs` |
| A1, A4, A6 | `node scripts/validate-preview-layout.mjs` |
| H8–H10 | `node scripts/validate-preview-races.mjs` |
| M2, M3, S1–S3 | `node scripts/validate-preview-media.mjs` |

Mark each checkbox only after the original scenario passes. Record the tested revision and evidence alongside the entry. Keep unresolved product decisions and untested scenarios separate from verified defects.

## P0 Blocker

- [x] **V1 · Previous voter’s selection remains visible after account switch or logout**
  - **Reproduction and impact** — Load the shade pilot vote as synthetic A with Strongly Support selected. Change session via a second tab to B with no prior choice. The header shows B but the original page shows A's selection. Repeat with logout and the same selection remains beside a logged-out header. Reload clears it in both cases.
  - **Acceptance** — In VoteForm.tsx invalidate personal state when session verification starts or identity changes. Clear prior choice, input, submitted state, errors and pending request key. Abort or ignore late reads and submissions from the previous identity. Require verified ownership before rendering personal state. Retest A → B, A → guest, delayed A response, same account re-login and browser back/forward cache.

## P1 High

- [x] **V2 · Empty success response falsely confirms a saved vote**
  - **Reproduction and impact** — Select an option and intercept the vote POST with HTTP 200 and an empty JSON object. The UI announces a saved vote. The real route normally sends ok=true. This test checks a malformed response, not a failed database commit.
  - **Acceptance** — Require a valid success payload. On ambiguous responses show confirmation pending, preserve the request key and reconcile against the current account before retry. Test missing ok, ok=false, 204, timeout after commit and replay.

- [x] **V3 · Ballot outage appears as a review hold**
  - **Reproduction and impact** — Simulate blank 503 responses on the public ballot and prior-vote reads. An open vote displays Voting is paused pending review.
  - **Acceptance** — Keep voting disabled when status is unknown. Distinguish service failure from an actual review state. Offer retry and restore the correct voting window.

- [x] **M3 · Delayed upload overwrites a newer media link**
  - **Reproduction and impact** — Hold /api/upload pending. Switch to Paste link and enter a new image URL. Release the earlier successful upload. The input disappears and the old file becomes the preview.
  - **Acceptance** — Cancel or invalidate earlier requests on replacement, removal and mode change. Ensure a late response cannot change the media selected for publication.

- [x] **M2 · Malformed replacement response removes the existing attachment**
  - **Reproduction and impact** — In /memes/new attach a successful upload, then replace it. HTTP 503 preserved the original. HTTP 200 with {} silently removed it. MediaAttach.tsx passes an empty string to onChange when url is missing.
  - **Acceptance** — Validate the replacement URL before changing state. Preserve the old attachment and explain the failure. Retry with the same file, malformed JSON, null, empty URL and blank 204.

- [x] **F1 · Meme Save draft button does nothing**
  - **Reproduction and impact** — On /memes/new enter a title, click Save draft, wait 1.3 seconds and reload. No stored title and blank field after reload. CreateMemeComposer supplies an empty save callback.
  - **Acceptance** — Persist scoped text drafts or remove the misleading action. Tell users whether the image must be selected again.

- [x] **F2 · Immediate reload loses the last edit in four composers**
  - **Reproduction and impact** — On report, petition, vote and share composers type First, wait one second, replace with Second and immediately reload. All four restore First. With 1.15 seconds before reload all four restore Third correctly.
  - **Acceptance** — Flush changes on lifecycle boundaries where safe. Indicate unsaved edits until persisted. Retest reload, route change and browser backgrounding without restoring a draft across accounts.

- [x] **F3 · Draft storage failure gives no warning**
  - **Reproduction and impact** — Simulate QuotaExceededError on sessionStorage writes in the report composer. Type text, wait for autosave and click Save draft. Nothing persisted and no failure warning appeared.
  - **Acceptance** — Show an accessible persistent warning, retain input, allow copy and retry. Never report success until storage succeeds.

- [x] **H8 · Home shows results from the previous tab**
  - **Reproduction and impact** — On home, delay the Petitions response, select Reports, then release Petitions. The URL and active tab still say Reports while petition cards replace report cards.
  - **Acceptance** — Only the current request may commit data, counts, errors or loading state.

- [x] **H9 · Older report search overwrites newer results**
  - **Reproduction and impact** — Reports, delay the search for bench, enter zzznomatch, then release the original result. The Pune bench report reappears under zzznomatch.
  - **Acceptance** — The latest query alone determines visible records.

- [x] **H10 · Older petition search overwrites newer results**
  - **Reproduction and impact** — Petitions, repeat with screen followed by zzznomatch. The shelter petition replaces the correct empty result.
  - **Acceptance** — Apply the same request ownership rule to typing, level selection and live filters.

- [x] **H1 · Reports can stall or invite a duplicate submission during an outage**
  - **Reproduction and impact** — On /reports · /api/reports, return HTTP 503. With a JSON error body — No reports yet, with invitation to post. With an empty body — Uncaught JSON exception and still loading at 8 s.
  - **Acceptance** — Show one recoverable error with Retry. Preserve the current filters and any previous results marked stale. Show an empty state only after a successful, valid empty response.

- [x] **H2 · Petitions can stall or invite a duplicate submission during an outage**
  - **Reproduction and impact** — On /petitions · /api/demands, return HTTP 503. With a JSON error body — No petitions yet, with invitation to start one. With an empty body — Uncaught JSON exception and still loading at 8 s.
  - **Acceptance** — Show one recoverable error with Retry. Preserve the current filters and any previous results marked stale. Show an empty state only after a successful, valid empty response.

- [x] **H3 · Failed vote lookup appears as no open votes**
  - **Reproduction and impact** — On /vote · /api/proposals, return HTTP 503. With a JSON error body — No open votes yet. With an empty body — Same false empty result.
  - **Acceptance** — Show one recoverable error with Retry. Preserve the current filters and any previous results marked stale. Show an empty state only after a successful, valid empty response.

- [x] **H4 · Failed profile search appears as no matching citizens**
  - **Reproduction and impact** — On /voices · /api/voices, return HTTP 503. With a JSON error body — No profiles match that search. With an empty body — Same false search result.
  - **Acceptance** — Show one recoverable error with Retry. Preserve the current filters and any previous results marked stale. Show an empty state only after a successful, valid empty response.

- [x] **H5 · Discussions mix load failures with first-post prompts**
  - **Reproduction and impact** — On /feed · /api/feed, return HTTP 503. With a JSON error body — No discussions yet. With an empty body — Both load error and invitation to start first discussion.
  - **Acceptance** — Show one recoverable error with Retry. Preserve the current filters and any previous results marked stale. Show an empty state only after a successful, valid empty response.

- [x] **H6 · Home combines service errors with an empty feed**
  - **Reproduction and impact** — On Home · /api/feed, return HTTP 503. With a JSON error body — Unavailable plus Nothing trending yet. With an empty body — Load error plus Nothing trending yet.
  - **Acceptance** — Show one recoverable error with Retry. Preserve the current filters and any previous results marked stale. Show an empty state only after a successful, valid empty response.

- [x] **H7 · Memes expose raw response parsing errors**
  - **Reproduction and impact** — On /memes · /api/memes, return HTTP 503. With a JSON error body — Unavailable. With an empty body — Raw browser JSON parsing exception shown to visitor.
  - **Acceptance** — Show one recoverable error with Retry. Preserve the current filters and any previous results marked stale. Show an empty state only after a successful, valid empty response.

- [x] **A1 · Keyboard focus escapes the home filter dialog**
  - **Reproduction and impact** — Open home Filter at 390 px. Focus stays outside the aria-modal dialog and the next Tab still lands outside. Escape closes it.
  - **Acceptance** — Focus the first meaningful control, keep Tab and Shift+Tab inside, make background inert, restore trigger focus on close. Test keyboard and screen reader.

## P2 Medium

- [x] **A6 · Log in extends beyond a 320 px screen**
  - **Reproduction and impact** — At 320 CSS px wide the Log in button ends at x=332.06, clipping about 12 px. No header control exceeded the right edge in the other nine measured widths.
  - **Acceptance** — Adjust small-screen spacing or move secondary links into the menu. Keep the whole login target visible at 320 px.

- [x] **A2 · Home tab controls have invalid semantics and missing arrow navigation**
  - **Reproduction and impact** — Focus All on home and press Right. Focus remains on All. axe flags aria-required-children because Filter is inside the tablist.
  - **Acceptance** — In HomeTrending.tsx move Filter outside. Implement roving focus, arrow keys, Home/End and associated panels, or use ordinary pressed buttons.

- [x] **A3 · Four filters have no accessible name**
  - **Reproduction and impact** — axe reports unnamed selects on /reports (type and level), /petitions (level), /vote (format), at both widths tested.
  - **Acceptance** — Associate visible labels with all four controls. Verify names remain meaningful after selection.

- [x] **A4 · Narrow screens hide filters and tabs beyond the initial view**
  - **Reproduction and impact** — On 320 px home, Votes, Discussions and Filter start beyond the right edge. Discussions and Filter also start offscreen at 360 and 390. Horizontal scrolling exists.
  - **Acceptance** — Keep Filter visible separately, signal further tabs, scroll selected tab into view. Verify at 320–390 and 200% zoom.

- [x] **S3 · Share popup extends beyond mobile viewport and lacks expected menu semantics**
  - **Reproduction and impact** — At 320×740 open Share on each of eight representative home cards. Copy link runs from x=127 to 349, 29 px beyond the viewport. The trigger advertises a menu but no menu role was exposed.
  - **Acceptance** — Check popup boundaries, flip alignment near edges, support keyboard dismissal and return focus. Use consistent disclosure or menu semantics.

- [x] **S1 · Clipboard denial closes the manual copy fallback**
  - **Reproduction and impact** — Deny clipboard writes on the home feed. Share → Copy link closes the menu and removes the URL needed for manual copy. The standalone vote panel displays the URL correctly.
  - **Acceptance** — Keep an accessible, selectable link visible until dismissed. Move focus to it and announce the failure.

- [x] **S2 · Stories claims a link was copied after clipboard denial**
  - **Reproduction and impact** — On the vote panel deny clipboard writes and select Stories. The UI states Link copied even after the write rejects. SocialShare.tsx sets a success message unconditionally.
  - **Acceptance** — Only announce a successful write after it resolves. Offer manual copy on denial. Treat popup blocking separately.

- [x] **M1 · Community shares lack a fallback for missing images**
  - **Reproduction and impact** — Force a 404 on each upload in Chromium at 390 px. All three community share detail pages retain a failed image with natural width zero and rendered width 358. All three meme detail pages show the branded fallback and Image unavailable.
  - **Acceptance** — Apply the meme fallback in apps/web/src/app/share/[id]/page.tsx. Keep the caption accessible and avoid repeated failed loads.

- [x] **F4 · Composer rendering triggers hydration mismatches**
  - **Reproduction and impact** — Chromium reported React hydration mismatches on composer navigation and reload. Report trace showed a server session-check paragraph replaced by a client composer div during hydration.
  - **Acceptance** — Make first render deterministic. Test cold and warm navigation with fast and delayed auth, including production build. No production failure inferred.

- [x] **C1 · Failed comment reads appear as empty threads**
  - **Reproduction and impact** — Simulate blank 503 on comments and engagement for report, petition and vote detail pages. Each simultaneously reports Comments temporarily unavailable and No comments yet. The report fixture has a thread.
  - **Acceptance** — Only assert no comments after a successful empty read. Retry without duplicating the thread or clearing a typed reply.

- [x] **D2 · Guest vote pages request private vote status and receive HTTP 400**
  - **Reproduction and impact** — Open each of three votes signed out. /api/votes/me?proposalId=… returns 400 on every width, nine requests total. VoteForm.tsx requests prior votes before session resolution.
  - **Acceptance** — Skip guest lookup. Use 401 for missing session and 400 for missing ID. Verify a signed-in returning voter's choice survives reload and a failed lookup is visibly unknown.

- [x] **D7 · Feed badges show global totals beside filtered results**
  - **Reproduction and impact** — Open /unreleased?type=report&city=Pune. One report matches but the Reports badge shows 3 and All shows 24. Even Kerala plus Pune returns zero matches while badges still show global counts.
  - **Acceptance** — Compute category totals within active non-type filters or label totals as global. Check combined geography, tag, query and zero-result cases.

- [x] **D1 · Reports omit City and Town level filters**
  - **Reproduction and impact** — /reports shows city-level records, but the level menu omits City and Town. API accepts both.
  - **Acceptance** — Generate the menu from supported levels. City should return the three city fixtures. Add town coverage.

- [x] **D6 · Searches with no matches imply that no content exists**
  - **Reproduction and impact** — Search zzznomatch in Reports, Petitions or Votes on a healthy server. All three claim no records exist and invite first submissions.
  - **Acceptance** — Distinguish no matches from no published records. Offer Clear search and keep the current query visible.

- [x] **D5 · Voices displays impossible page numbers**
  - **Reproduction and impact** — Open /unreleased/voices?page=9999. The 12-profile fixture shows Page 9999 of 1 with first-page content.
  - **Acceptance** — Use the server-normalized page for the URL, pager, buttons and displayed records. Test 0, negative, malformed and beyond-last page numbers.

- [x] **D3 · Feed accepts invalid limits inconsistently**
  - **Reproduction and impact** — GET /api/feed?limit=-1 returns 23 of 24 records. Zero and abc return 24, 1.5 returns one. The ranked path uses negative slice indexes.
  - **Acceptance** — Centralize positive integer validation in app/api/feed/route.ts before selecting storage. Reject invalid values consistently or document one clamp policy. Check 1, 80, 81 and fallback parity.

- [x] **D4 · Discussions heading describes a mixed feed**
  - **Reproduction and impact** — /feed and /explore show a Discussions heading and discussion-specific creation CTA while listing reports and other types. /explore redirects by design.
  - **Acceptance** — Name the mixed list Community feed or request type=discussion and show only the three discussions. Match loading and empty labels.

## P3 Low

- [x] **A5 · Nested article landmarks duplicate screen-reader navigation**
  - **Reproduction and impact** — Home has 48 article elements for 24 posts, including 24 nested articles. This is semantic duplication, not proof of duplicate visible cards.
  - **Acceptance** — Give each post one article landmark. Check screen-reader article navigation.

- [x] **R2 · Missing post page has duplicate main landmarks and HTTP 200**
  - **Reproduction and impact** — /p/jnk-261229-zzz-9999 shows 404 content inside two main landmarks with HTTP 200. Streamed responses can explain the status.
  - **Acceptance** — Use one main landmark, helpful recovery navigation and verify no indexing of missing content. Verify status separately in production build.

- [x] **R1 · Direct share collection URL returns 404**
  - **Reproduction and impact** — Direct /share returns 404 at all three widths. /share/new and individual shares work. No broken inbound link established.
  - **Acceptance** — Decide whether to redirect to the share filter or leave the collection URL unsupported. Test any published links.

## Follow-up decisions

- Discussion drafts now survive a reload in the same tab, including selected hashtags. A confirmed publication clears the draft. The hashtag picker supports arrow keys, Enter, Escape and pointer selection.
- Reports, Petitions and Votes store search terms and filters in the URL. Search text is visible in copied links and browser history. Edits replace the current entry. Selecting a different home category creates a history entry so Back and Forward restore the previous selection.
- A link to `/feed?q=rain` applies the query on the mixed feed. Clearing it returns to the unfiltered list.

## Remaining verification

The production build passed. Resolve the 47 lint warnings separately. Confirm the required HTTP status for streamed missing posts, verify screen-reader behavior on physical devices and repeat authenticated flows against staging services. See the [QA report](qa-preview-2026-12-29.md) for the original observations and outstanding native and scale checks.
