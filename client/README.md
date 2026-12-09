# Wolfie Companion client

React, TypeScript, and Vite provide the student interface. The browser uses Supabase Auth, PostgreSQL RPCs/RLS, private Storage for own-avatar access, and Realtime subscriptions for social updates. Selected operations use Express through relative `/api` URLs. See the [project overview and current architecture](../README.md).

## Development and configuration

Use Node.js 22.13+ in the 22.x line or Node.js 24+, with npm. There is no root package. Follow the [configuration assessment](../docs/m5-reproducibility.md) and [account setup](../docs/supabase-accounts.md) for backend provisioning and OAuth. Historical branch instructions are not prerequisites for current main.

From `client/`, install with `npm ci`. Create `.env.local` from [`.env.example`](.env.example) only if it does not already exist:

| Setting | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Required public Supabase configuration. |
| `VITE_MAPTILER_API_KEY`, `VITE_MAPTILER_MAP_ID` | Optional map background; use an approved public key with provider origin/quota restrictions. Location browsing works without tiles. |
| `VITE_CAMPUS_FEEDBACK_URL` | Optional HTTPS/mailto destination for location suggestions. |

All `VITE_` values are public in the built bundle. Keep privileged keys on the server. Restart Vite after local environment edits; production setting changes require rebuilding.

Run `npm run dev -- --host localhost --port 5173 --strictPort` and open http://localhost:5173. Start Express separately using the [server reference](../server/README.md). Vite proxies `/api` to `127.0.0.1:3000`. Supabase's redirect allowlist must include the exact frontend `/auth/callback` URL; Google's authorized redirect is the Supabase callback. PKCE sign-in must finish in the browser that started it.

Production routing is defined in `vercel.json`: `/api` forwards to Render, and remaining paths serve the SPA. The Vite development proxy is not part of the build.

## Expected loading behavior

The Vercel frontend can load while the Render API is waking after inactivity. Features that call Express, such as library occupancy, may therefore take longer on initial access. Ordinary Supabase data requests do not pass through Render. Library live/history requests each allow 90 seconds, including response-body reading, and show delayed-loading guidance after five seconds. Failed requests offer manual retry; there is no automatic retry or keep-alive traffic. This request budget does not guarantee that the hosting platform will respond successfully.

The campus map initializes separately from the API: `CampusMap.tsx` asynchronously imports MapLibre and its Leaflet bridge, starts the WebGL renderer, and loads the configured MapTiler style and its resources (including tiles, glyphs, and sprites). These steps can take a moment on initial access; map backgrounds are fetched directly from MapTiler, so their loading is independent of Render cold starts. Location records come from Supabase. If map initialization or tile loading fails, the UI offers **Retry map**, and the location list remains usable. No fixed map-loading duration is guaranteed.

## Implementation map

| Area | Main modules and detailed reference |
| --- | --- |
| Accounts and privacy | `account.ts`, `useAccount.ts`, `Profile.tsx`, `studentPrivacy.ts`; [privacy controls](../docs/privacy-controls-ui.md). |
| Courses and discovery | `ManualClasses.tsx`, `ScheduleImportPreview.tsx`, `classmates.ts`, `courseRecommendations.ts`; [semester enrollments](../docs/semester-aware-enrollments.md), [recommendations](../docs/course-classmate-recommendations.md). |
| Social features | `friendshipApi.ts`, `messaging.ts`, `groupMessaging.ts`, `studyGroupApi.ts`; [direct messages](../docs/direct-messaging.md), [group messages](../docs/group-messaging.md), [Study Buddies authorization](../docs/study-buddies-authorization.md). |
| Coursework | `academicItems.ts`, `AcademicCalendar.tsx`, `academicReminders.ts`, `courseReviews.ts`; [academic items](../docs/academic-items.md), [review management](../docs/course-evaluation-review-management.md). |
| Campus resources | `CampusExplorer.tsx`, `CampusMap.tsx`, `CrowdMeter.tsx`, `libraryOccupancyApi.ts`; [Campus Explorer](../docs/campus-explorer.md), [occupancy contract](../docs/library-occupancy.md). |

Authenticated profiles and courses persist in Supabase; new accounts start empty. Fictional fixtures do not fill empty or failed live classmate results. Enrollment and discovery depend on term, offering, verification, and sharing rules; saved classes do not establish official registration. Messaging uses Realtime with polling reconciliation, not Socket.IO.

## Schedule import

Choose Import schedule beside Your courses, select a PNG/JPEG up to 10 MiB and a class-list or weekly-calendar layout, then explicitly request extraction. File selection stays local; extraction sends the image to Google Vision. Review/correct detected courses and sections and choose professors before confirming enrollment. Extraction and draft edits do not save courses; confirmation persists them through the account workflow. The endpoint does not store screenshots or OCR text.

Manual entry works without Vision. Local extraction requires the server's non-production opt-in and ADC; deployed extraction uses the authenticated mode and durable daily quota. See [local OCR setup](../server/README.md#browser-schedule-preview-local-development) and [hosted OCR setup](../server/README.md#production-schedule-import-render--vercel).

## Study Spot Finder and images

Explore → Study spaces (`?view=spaces`) shows five university library readings. List entry fetches once; detail navigation reuses live results and independently fetches historical data. Requests allow 90 seconds with delayed-loading guidance after five seconds. Failed requests offer independent manual retries. There is no polling or successful-reading refresh button; leaving and reopening requests again.

Display timers mark readings stale after five minutes and remove current metrics after 30 minutes without fetching. History is a reference-week histogram, not a forecast; zero and missing values remain distinct. Remaining occupancy capacity is not a count of empty seats. Static facilities and sensor coverage have separate qualifications in the [occupancy documentation](../docs/library-occupancy.md). Student reporting and report storage are retired.

`libraryDetails.ts` defines image paths, alt text, credits, source URLs, and positions. The build publishes the five allowlisted WebP photos from `public/images/library/` and excludes original JPEGs. Update the allowlist in `vite.config.ts` if names change. Missing images use named placeholders. See [photo credits and permission status](../docs/library-image-credits.md); third-party reuse permissions remain unverified.

## Commands and verification

Run from `client/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server; use the strict-port options above for OAuth. |
| `npm test` | Vitest component/service tests. |
| `npm run lint` | ESLint. |
| `npm run build` | TypeScript checks and production build. |
| `npm run preview` | Preview the built assets locally; does not provide the Vercel API rewrite. |
| `npm test -- libraryOccupancy.test.tsx` | Focused occupancy behavior checks. |

From the repository root, `node client/test/library-occupancy-browser.mjs` uses installed Chrome/CDP and synthetic data to check responsive layouts at 1280/820/375px, keyboard access, expiry, images, and request counts. Screenshots go to its printed temporary directory. `CHROME_PATH` selects Chrome if needed.

The same harness accepts `--production` for an isolated production build/photo check and `--optimize-photos` to produce WebP copies through Chrome canvas, up to 1200px wide. Optimization starts at quality 0.90 and reduces quality only above the approximately 250 KB target, preserving originals. Its synthetic preview is `/test/library-occupancy-preview.html`; it does not contact SBU or bypass real account authorization.

Mocked tests do not establish live OAuth, policies, Realtime, Storage, moderation, map, or Vision behavior. CI runs client lint/build; run client tests locally as well. See the [testing plan and results](../docs/test-plan-and-results.md) for broader acceptance coverage.
