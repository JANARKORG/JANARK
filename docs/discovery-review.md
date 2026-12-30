# Civic discovery development review

30 December 2026 · Local disposable preview only

## Screenshots

| Page | Desktop | Mobile |
|---|---|---|
| Communities | [1440](screenshots/discovery/communities-1440.png) | [390](screenshots/discovery/communities-390.png) |
| Community details | [1440](screenshots/discovery/community-1440.png) | [390](screenshots/discovery/community-390.png) |
| Events | [1440](screenshots/discovery/events-1440.png) | [390](screenshots/discovery/events-390.png) |
| Event details | [1440](screenshots/discovery/event-1440.png) | [390](screenshots/discovery/event-390.png) |
| Civic News | [1440](screenshots/discovery/news-1440.png) | [390](screenshots/discovery/news-390.png) |
| Public Institutions | [1440](screenshots/discovery/institutions-1440.png) | [390](screenshots/discovery/institutions-390.png) |
| Navigation drawer | | [390](screenshots/discovery/navigation.png) |

Desktop previews include two 80px ad markers. No advertising provider is activated. The small N badge is the Next.js development indicator. The preview uses fictional community and event data. No test stories are shown to readers.

## Reproduction and results

Follow [the preview instructions](../post-launch/README.md). Use a fresh seeded preview for the discovery check and a fresh unseeded preview for the OTP workflow suite. The latter checks membership before and after authentication and before explicit confirmation.

- Chromium passed 36 page and viewport combinations at 360, 390, 768, 1024, 1440 and 1920 CSS pixels. The script checks document and card width, navigation, login prompt, search, calendar, empty results, source separation and authority lookup.
- 31 participation, schema and registry tests plus two seeded preview tests passed. Two integrated participation workflows passed, including rescheduling, withdrawal, approvals, transfer, restrictions and private bookmarks.
- TypeScript passed. Migration, capability, authentication, moderation, feed, containment, projection, telemetry and draft validators passed.
- Feature validation passed 50 of 50. Smoke reported 50 of 50 including four skipped detail paths with empty fixture lists. Mobile validation passed. Native source checks passed 139 of 139. No native device builds or screen-reader audit were performed.

## Editorial and service data

The development endpoint reads the versioned registry in apps/web/src/lib/civic-registry.json. The file contains public reference data only. No account or civic activity is sent to publishers. Changes require review in source control. Pending submissions, private reviewer notes and credentials must stay out of the file.

Each eligible news source requires an id, publisher, exact HTTPS origin, permission basis, approved status and review date. Each story needs a sourceId, URL, title, attributed short summary, kind, region, category, publication and retrieval timestamps, review date and approval status. Corrections use dated public notes. A later retraction supersedes the same canonical URL. The registry filters credentials, unapproved origins, duplicates and stale reviews. The 180-day review window is a development default awaiting editorial approval. This is a read-only publication filter. It performs no scraping or remote ingestion.

National service records were checked against [CPGRAMS](https://pgportal.gov.in/), [National Consumer Helpline](https://consumerhelpline.gov.in/public/) and [RTI Online](https://rtionline.gov.in/). The directory only identifies each service's official channel and sponsoring department or ministry. It makes no claim to have verified local jurisdictions.

## Remaining dependencies

- Obtain permission for source feeds and approve an editorial review workflow before publishing news. News submission, personal saves and reviewed cross-links are pending. No article or source is approved in this build.
- Populate authoritative local jurisdiction boundaries, service aliases, contact provenance and reviewed links to civic records. Location matching is text-based. Institution suggestions and corrections currently use the existing feedback channel. No automated conversion from recipients or direct government filing exists.
- Community categories use the eight SQLite-supported values. Expanded categories, approved media covers, recent activity ranking and safe aggregate counts need further work. Event formats use existing categories. There is no structured online venue field or joined-community-only feed. The calendar marks the loaded page and supports date navigation.
- Production exposure, January migrations, advertising activation and external services remain unchanged. Review all controls with assistive technology and test translated and dark themes before wider release.
