# Wolfie Companion API

Node.js, Express, and TypeScript provide the operations that require server-side validation, private credentials, or external services. Most application data access goes directly from the client to Supabase under RLS and restricted RPCs; this server is not a general CRUD layer. See the [current architecture](../README.md#deployment-and-architecture).

## API surface

| Route | Responsibility |
| --- | --- |
| `GET /api/health` | Provider-independent health status. |
| `GET /api/libraries`, `GET /api/libraries/:id/history` | Anonymous aggregate university occupancy and history. |
| `POST /api/avatar` | Authenticated own-avatar validation and upload. |
| `/api/classmate-picture`, `/api/friend-picture`, `/api/group-picture` | Authenticated, authorized peer-picture resolution. |
| `/api/course-reviews` | Authenticated review publishing with enrollment checks and external moderation. |
| `POST /api/schedule-preview` | Opt-in schedule OCR; local and authenticated hosted modes are described below. |

`src/app.ts` assembles routes and accepts injected OCR/occupancy services for tests. `src/index.ts` loads environment configuration and starts the listener. Vercel forwards the deployed client's `/api` requests to Render; local Vite forwards them to port 3000.

## Development and configuration

Use Node.js 22.13+ in the 22.x line or Node.js 24+, with npm. From `server/`, run `npm ci`, then `npm run dev`. Copy [`.env.example`](.env.example) to `.env` only if it does not exist. Express loads `.env` from its working directory through dotenv; shell values take precedence. Restart after environment edits. Vite separately loads `client/.env.local`.

| Setting | Requirement |
| --- | --- |
| `PORT` | Defaults to 3000; coordinate changes with frontend routing. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Caller validation/API operations; must match the client project. Not required for health or library reads. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only; peer pictures, review publishing, and hosted OCR quota reservation. |
| `OPENAI_API_KEY` | Server-only review moderation; unavailable moderation prevents publishing. |
| `COURSE_REVIEW_HARD_BLOCK_TERMS` | Optional comma/newline-separated moderation terms. |
| `ENABLE_SCHEDULE_PREVIEW`, `ENABLE_AUTHENTICATED_SCHEDULE_PREVIEW`, `SCHEDULE_PREVIEW_ORIGIN`, `NODE_ENV` | Select local/hosted OCR mode and exact accepted origin; see below. |
| `GOOGLE_APPLICATION_CREDENTIALS` | Optional path to a private Google credential file; local user ADC is another option. |

Keep service keys, provider keys, credential JSON, tokens, and private image/OCR output out of Git and browser variables. Google OAuth credentials belong in Supabase Auth; they do not configure Vision. For provisioning, see the [configuration assessment](../docs/m5-reproducibility.md) and [account setup](../docs/supabase-accounts.md). The dated assessment predates the hosted OCR mode and deployed API routing documented here.

## Render hosting constraints

The API uses Render's Free web-service tier. [Render documents](https://render.com/docs/free#spinning-down-on-idle) that an idle service spins down after 15 minutes without inbound traffic and takes about a minute to wake on the next request. Initial `/api` requests forwarded from Vercel can therefore be delayed or fail during startup. This affects Express-backed features, including library occupancy; direct browser-to-Supabase requests and MapTiler resources have separate loading paths.

The library frontend allows 90 seconds per live/history request, with delayed-loading guidance and manual retry on failure. There are no background keep-alives. This mitigates startup delays without guaranteeing availability; the [hosted verification record](../docs/library-occupancy-readiness.md#cold-start-resilience-observed-versus-tested) distinguishes observed latency from a controlled cold-start test.

Render's Free tier has an ephemeral filesystem, no persistent disk, and usage limits that can suspend service. Application records and avatars live in Supabase PostgreSQL/Storage rather than local Render files. Library live/history caches are process-local memory: restarts clear them, and subsequent requests fetch upstream data again. See [Render's hosting limits](https://render.com/docs/free) for current platform constraints.

## Database access and Prisma

Active database access uses `@supabase/supabase-js`, table operations, and database RPCs. Most calls originate in the authenticated browser and are enforced by database policies/functions. Express also uses the Supabase SDK for selected authorized operations, including peer-picture resolution, moderated review publishing, and hosted OCR quota reservation. Application schema and authorization changes live in `supabase/migrations/`.

The [account design decisions](../openspec/changes/add-supabase-accounts-and-enrollments/design.md#decisions) explain the move away from the planned Prisma layer: proxying every operation through Express would duplicate Supabase's authorization layer, and the implementation chose versioned Supabase SQL migrations rather than adopting an unconfigured ORM. Prisma did not become the application's active database access layer.

Prisma-related files and dependencies are intentionally retained for potential future architectural changes. They remain a tooling scaffold, separate from current application data access; the build still generates Prisma Client as described below.

## Commands and Prisma tooling

Run from `server/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the watched TypeScript API; default port 3000. |
| `npm test` | Isolated API/service tests with injected providers and synthetic fixtures. |
| `npm run build` | Generate Prisma Client, then compile TypeScript. |
| `node --import tsx --test test/libraryOccupancy.test.ts` | Focused occupancy tests without calling SBU. |
| `npm run ocr:schedule -- --image /absolute/path/solar.png --layout class-list` | Explicit paid-provider OCR experiment when configured. |

There is no server lint or start script. CI runs the server build/tests, client lint/build, and Deno checks/tests for the optional reminder-email Edge Function. Mocked checks do not verify deployed OAuth, database policies, provider access, or credentials. SQL fixtures under `supabase/tests/` are for disposable isolated PostgreSQL only; never run their bootstrap on hosted/shared Supabase.

Prisma remains a scaffold with no application models. Express routes do not import `src/lib/prisma.ts`, and normal API startup/build needs no database connection. The build generates the ignored client at `src/generated/prisma`, matching that module's import.

Separate Prisma tooling defaults to `.env` and `DATABASE_URL`. Set `PRISMA_ENV_FILE=.env.supabase` in the invoking shell before a Prisma command to select that existing file and `DIRECT_URL`; placing the selector only inside that file cannot select it. Shell values take precedence. Express does not use this selector. Application schema changes are maintained in `supabase/migrations/`, not Prisma migrations. Review full migration filenames and prerequisites: duplicate version prefixes mean automated full-chain replay is not established.

## Library occupancy

`GET /api/libraries` is an anonymous, read-only aggregate endpoint used by the
library UI; legacy report backend routes and storage initialization are retired. Requests go
only to SBU's fixed population proxy for IDs 1–5; caller cookies, authorization,
query parameters and arbitrary URLs are not forwarded. No API key, new dependency,
database migration or additional environment setting is needed.

The response is `{ "libraries": [...] }`, always with five catalog entries. Example
entry for a successful reading of 450 people (illustrative, not a live fixture):

```json
{
  "id": 1,
  "name": "North Reading Room",
  "capacity": 900,
  "population": 450,
  "percentage": 50,
  "crowdLevel": "Low",
  "estimatedRemainingCapacity": 450,
  "status": "fresh",
  "retrievedAt": "2026-11-24T12:00:00.000Z",
  "freshUntil": "2026-11-24T12:05:00.000Z",
  "usableUntil": "2026-11-24T12:30:00.000Z",
  "sourceUrl": "https://library.stonybrook.edu/how-busy-are-the-libraries/"
}
```

Catalog capacities are North Reading Room 900, Central Reading Room 300, Health
Sciences Library 350, Music Library 110, and 3rd Floor 300, verified from SBU's
widget configuration. They are occupancy denominators, not available-seat counts.
Remaining capacity is `max(0, capacity - population)`, not a promise of empty seats.
Percentages are rounded and capped at 100; Low is through 50%, Moderate through
80%, Busy above 80%. Valid over-capacity counts remain visible in `population`.

Fresh readings are reused for five minutes from retrieval. Concurrent misses share
one in-flight request per library. Five requests run concurrently; one library's
failure does not discard the other results. Each upstream request has a five-second
timeout covering headers/body. Failed requests enter a 30-second retry cooldown.
The last good value can be returned as `stale` through 30 minutes from its original
retrieval; failures do not renew its timestamp. After that it becomes `unavailable`:
population, percentage, level, estimated remaining capacity and all three time
fields are null. No fabricated zeros are used. Valid measured zero remains 0%/Low.
Malformed JSON, HTTP failures, missing/non-numeric/negative/non-finite counts and
counts strictly above 1.5 times capacity are failures. The anomaly boundary is
confirmed in SBU's [widget fetchPopulation implementation](https://library.stonybrook.edu/wp-content/plugins/sbu-occupancy/assets/js/occupancy.js):
`raw > cap * 1.5`. Wolfie uses stale/unavailable instead of SBU's zero fallback.

`retrievedAt` is our successful fetch completion time, not a sensor timestamp.
The frontend uses `freshUntil` and `usableUntil` to advance freshness
locally: stale at five minutes, unavailable with no usable current metrics after
30 minutes even if the view stays open. That display-only expiry must not make
requests. The backend supplies those timestamps without renewing cached retrieval times.

There are no background jobs, polling, or automatic retries. Expiry alone sends no
requests; a subsequent endpoint call checks freshness. Responses use
`Cache-Control: no-store` so browser/CDN caches do not extend backend freshness.
The default service is shared within one Express process, including concurrent
visitors. Restarts clear it; separate instances have separate caches and may each
contact SBU. No report storage or persistent disk is needed for library occupancy or API startup.
`/api/health` does not call SBU. `GET /api/libraries/:id/history` now provides an
independent one-hour-cached histogram for IDs 1–5, using fixed dayOffset 0, 60-minute
24-bucket windows and SBU's official reference weeks (IDs 1–3: 52; ID 4: 48,49,50;
ID 5: 49,50,51). History success/in-flight/failure keys include room and week
selection; provider metadata must match. See the [history contract and verified findings](../docs/library-occupancy.md)
for returned order/reference timestamps, missing/zero/over-capacity handling,
history-only failure states, and request/caching tests. No live cache behavior changes.

Focused verification: from `server/`, run
`node --import tsx --test test/libraryOccupancy.test.ts`; `npm test` includes these
tests alongside existing backend checks. Tests inject fetch/time and do not call
SBU. `npm run build` performs the existing Prisma generation and TypeScript build.

## Retired student reporting

The former `GET /api/locations`, `GET /api/locations/:id`, and `POST /api/locations/:id/reports` routes return 404 for ordinary requests. Startup does not read/write report JSON, require report storage, or consume the former report-path setting. Existing report files remain unused and untouched. Supabase `campus_locations` and its `study_spot` category belong to Campus Explorer and are separate.

## Schedule OCR experiment: cloud setup

The standalone CLI uses Google Vision document OCR. Its credentials are separate from Supabase Google sign-in; the browser import route below reuses the OCR parser/provider. Link project billing and enable Vision. Local client libraries use Application Default Credentials (ADC); `gcloud init`/CLI login alone does not configure ADC.

```sh
gcloud init
gcloud services enable vision.googleapis.com --project=YOUR_PROJECT_ID
gcloud auth application-default login
gcloud auth application-default set-quota-project YOUR_PROJECT_ID
```

Replace YOUR_PROJECT_ID with your authorized Google project ID. The caller needs API use permissions (Service Usage Consumer when required). Leave `GOOGLE_APPLICATION_CREDENTIALS` unset when using local user ADC, since it overrides credential discovery. Never commit credentials. Each valid invocation sends image bytes directly to Google with one document-OCR request, a 30-second provider deadline, and no automatic retries. No storage bucket is needed.

Official references: [setup](https://docs.cloud.google.com/vision/docs/setup), [authentication](https://docs.cloud.google.com/vision/docs/authentication), [document OCR](https://docs.cloud.google.com/vision/docs/ocr).

### Parsing boundaries

Select `class-list` for SOLAR rows or `weekly-calendar` for calendar blocks. Codes use 2–4 department letters and a three-digit number: `cse416`, `CSE-416`, and `CSE 416` normalize to `CSE 416`. Longer identifiers and number suffixes are not silently truncated; ambiguous `CSE 4I6` requires review. This is syntactic extraction, not catalog matching or proof of enrollment.

Positioned words are grouped by lines and blocks, with large horizontal gaps separating columns. Explicit term headings can apply across a screenshot; local terms take priority. Missing or conflicting terms remain null. Sections require explicit labels such as `LEC 01`, `LAB L02`, or `Section 01`. Calendar block labels can span lines; uncertain associations are omitted. Titles require an explicit `Title:` label in this baseline. Without geometry, only same-line codes are extracted and metadata is omitted. Repeated meetings merge by code and term, retaining evidence and lecture/lab sections. Different explicit terms remain separate.

Output always has `schemaVersion: 1`, `requiresReview: true`, and unverified class candidates with evidence and warnings. Raw text is preserved. No-text and no-course warnings distinguish successful empty extraction from cloud failures. Review/correction is required before any future enrollment use.

### Run the experiment

From `server` (install dependencies with `npm ci`):

```sh
npm run ocr:schedule -- --image /absolute/path/solar.png --layout class-list
npm run ocr:schedule -- --image /absolute/path/calendar.jpg --layout weekly-calendar
```

For clean JSON stdout without npm's script banner:

```sh
node --import tsx src/ocr/cli.ts --image /absolute/path/solar.png --layout class-list
```

Only local PNG/JPEG files up to 10 MiB are supported; signatures are checked before cloud access. A corrupt file with a valid signature can still be rejected by Google. Missing/bad flags and unreadable files fail before any OCR request. The command exits nonzero on failures, prints actionable errors to stderr, and never turns a provider failure into a successful empty result.

It prints raw OCR text plus draft classes/evidence to your terminal. Screenshots may contain personal data: crop/anonymize them and keep raw output out of commits. Images and results are not automatically persisted, but shell redirection intentionally saves output. The CLI itself does not call the HTTP endpoint or change enrollments.

If authentication fails, repeat ADC login; check an overriding `GOOGLE_APPLICATION_CREDENTIALS` path. For access denied, verify billing, API enablement, permissions, and quota project. For quota/timeouts, retry manually later. Default `npm test` uses synthetic fixtures and injected providers, requiring no credentials or paid API calls.

### Evaluation

Six synthetic PNG screenshots, expected codes/metadata, and the live-evaluation checklist are in `test/fixtures/schedule-ocr/`. See [EVALUATION.md](test/fixtures/schedule-ocr/EVALUATION.md) for per-layout precision/recall, duplicate and correction reporting. The recorded experiment evaluation reported a billing blocker; that historical result does not establish current deployment status or real-world OCR accuracy.

Attached section labels such as `CSE 310-01` now yield section `01`, preserving leading zeros. A bare Lecture line followed by `8:00 AM` is not a section. Conflicting attached/explicit labels are flagged for review. Common location tokens BLDG/ROOM/RM are excluded as departments; other syntactic false positives can remain, so this is still unverified extraction rather than catalog matching.

## Production schedule import (Render + Vercel)

This reuses the existing Google Vision project and `/api/schedule-preview` route.
The hosted mode verifies the Supabase bearer token and student eligibility before
reading uploads. The frontend attaches its current signed-in session automatically.

1. Review and apply `supabase/migrations/202611230001_authenticated_schedule_ocr.sql`
   in the existing Supabase project's SQL Editor. It adds only a usage-counter table
   and a service-role-only reservation function; it does not change courses or accounts.
   Do not run the test bootstrap on the hosted project.
2. In the same Google project used for local OCR, open IAM & Admin → Service Accounts.
   Use a dedicated service account with API-use permissions (Service Usage Consumer
   when required). If a JSON credential is needed, Keys → Add key → Create new key → JSON.
   Personal `gcloud auth application-default login` credentials remain local; do not
   upload those. No Storage bucket or broad Owner/Editor role is needed for inline images.
3. In Render → backend service → Environment → Secret Files, add
   `google-vision.json` and paste the service-account JSON file contents.
   Never commit the downloaded file or put it in Vercel.
4. Add these Render environment variables:

   ```dotenv
   GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/google-vision.json
   ENABLE_AUTHENTICATED_SCHEDULE_PREVIEW=1
   SCHEDULE_PREVIEW_ORIGIN=https://wolfiecompanion.vercel.app
   ENABLE_SCHEDULE_PREVIEW=0
   NODE_ENV=production
   ```

   Keep the existing `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and
   `SUPABASE_SERVICE_ROLE_KEY` values. The service key is used only on the backend
   to reserve quota. No new frontend environment variables are needed.
5. Deploy the configured backend and frontend through the normal release workflow. The
   existing Vercel `/api` rewrite forwards the upload and Authorization header.
6. Sign into the production site with an eligible student account. In Your courses,
   choose Import schedule, select a PNG/JPEG and layout, and Extract classes. Review
   the detected rows and choose professors before saving. Extraction alone does not
   save courses. A health check does not verify Vision access.

Limits: 5 attempts per student and 100 total per UTC day. Reservations are atomic
in Supabase and persist across restarts/replicas. A reserved attempt is consumed even
if Google fails or the browser cancels; no automatic paid retries occur. One request
runs at a time per backend process. Invalid authentication or failed file-size/type/signature validation does not reserve quota. A corrupt image that passes these checks may still consume an attempt.
Only date, quota scope (student ID or global), and attempt counts are stored; this
endpoint does not store images or OCR text. Google receives each extracted image.
These app limits do not cap usage by other applications sharing the Google project.

401: sign in again. 403: check eligible account and exact frontend origin. 429: wait
for an active request or the next UTC day, depending on the message. 503 about usage:
check the migration and backend Supabase service key. 502/504: check Google credentials,
Vision enablement, billing/permissions, or provider timeout. Turning
`ENABLE_AUTHENTICATED_SCHEDULE_PREVIEW=0` disables hosted extraction; manual course entry
remains available. The local development mode below is separate.

References: [Render secret files](https://render.com/docs/configure-environment-variables#secret-files),
[Vision authentication](https://docs.cloud.google.com/vision/docs/authentication).

## Browser schedule preview (local development)

Set `ENABLE_SCHEDULE_PREVIEW=1` in `server/.env`, keep `NODE_ENV` non-production and `ENABLE_AUTHENTICATED_SCHEDULE_PREVIEW=0` for this local mode, and configure ADC as above. Start the API from `server`:

```sh
npm run dev
```

Start the UI from `client` in a second terminal:

```sh
npm run dev -- --host localhost --port 5173 --strictPort
```

Open `http://localhost:5173`, then Import schedule beside Your courses. Choose a PNG/JPEG up to 10 MiB, select its layout, and click Extract classes. Review/edit course and section rows, add/remove classes, or Clear/Close. Confirm the reviewed courses and professors to save through the signed-in Supabase enrollment workflow; saved courses restore after reload/login. Extraction alone does not save enrollments or verify official registration. Google ADC/billing/API setup is still required for real extraction; each explicit extraction uses an OCR unit.

POST `/api/schedule-preview?layout=class-list|weekly-calendar` accepts raw image bytes with matching PNG/JPEG content type, `X-Schedule-Preview: 1`, and Origin `http://localhost:5173`. The Vite proxy forwards it to the API. `SCHEDULE_PREVIEW_ORIGIN` can specify another exact HTTP localhost/127.0.0.1 origin if using a different Vite port. Local opt-in binds the server to 127.0.0.1 and is always disabled in production. It rejects unrelated origins/headers and allows one active extraction at a time. Hosted access requires the separate authenticated opt-in described above.

Responses contain only `{ rows: [{ code, section, warnings }], warnings, requiresReview: true }`; raw OCR text and image positions remain outside the browser response. Errors use 400 invalid input, 413 too large, 415 unsupported media, 403 local access checks, 404 disabled, 429 busy, and 502/504 provider failure/timeout. Clear/replacement discards browser results, but cannot guarantee cancellation of an already accepted Google request. No images/results are persisted or logged by this endpoint.

Calendar parsing also associates explicit section labels in separate OCR regions when they are directly below the course in the same column, within a bounded distance and without an intervening course. Associations remain heuristic and require review.

## Account pictures

`POST /api/avatar` accepts an authenticated raw PNG/JPEG up to 5 MiB, verifies the student's Supabase token/eligibility, decodes and bounds the image, and uploads a re-encoded private image with the caller's own Storage permissions. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`; no service-role key is needed. See [account setup and policy tests](../docs/supabase-accounts.md) for startup, Google configuration, migrations, avatar cleanup, and rollback. Unlike schedule OCR, this route supports configured production use and does not call Google Vision.
