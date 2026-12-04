# IMPLEMENTATION-PLAN-WITH-PYTHON — Easy Travel AI Agent App

**Status:** DRAFT · Written 3 December 2026 · Sources: `PRD.md` (Rev 11) and `TECH-STACK-WITH-PYTHON.md` (v1).
**Scope:** split the current Next.js app into a Next.js/TypeScript frontend and a Python REST backend. The existing `IMPLEMENTATION-PLAN.md` remains the record of the single-app build. **No step here has been started.**

This plan keeps the working app live while the split is built beside it. The current Next.js routes and server actions stay in place until the Python flow passes the cutover checks; rollback is the previous Vercel deployment, not a data migration.

> **Decision, 3 Dec 2026:** the pilot has **no user authentication**. Plans stay anonymous and the API is protected only by a service token between Next and Python, per-IP rate limits, and provider spend caps. That is a deliberate pilot trade-off; it is not a claim that the API is secure.

---

## The order in one line

**Prove the Python service can deploy and read the existing data → port the read paths → port plan creation → port the hotel path → port the exports → cut Next over behind a BFF → remove the old secrets → harden and audit.** Each step ends in a URL or a file you can open, not just a passing import.

---

## Before Step 1 — decisions and credentials

1. **Python host.** Choose Render, Fly.io or Railway. Verify its request timeout is longer than one model call (target 300 s). If it cannot hold a 120 s request, plan generation needs a background job before cutover — a larger change. **Do not start Step 5 until this is known.**
2. **BFF vs direct.** Use the Next BFF. The browser never gets the Python URL, the model key, the Nuitee key or the Supabase service key.
3. **Service token.** Generate a random `INTERNAL_API_TOKEN`; Next sends it to Python. This is service-to-service auth, not user login.
4. **Credentials.**
   - Python: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MODEL_API_KEY`, `MODEL_ID`, `MODEL_BASE_URL`, `HOTEL_API_KEY`, `HOTEL_API_BASE_URL`, `INTERNAL_API_TOKEN`.
   - Next: `PYTHON_API_URL`, `INTERNAL_API_TOKEN`.
   - The current `.env.local` values are the source for the model and Nuitee keys; never commit them.
5. **Work on a branch** (`feat/python-backend`). Do not merge until Step 9 passes. The current `main` deployment remains live.
6. **No schema change is planned.** The existing `plans` table and its 19 rows are reused. If a migration becomes necessary, it is additive and applied once.
7. **Snapshot the current state.** Record `git rev-parse HEAD` and the current Vercel deployment URL in `WORKLOG.md` before the first cutover commit.

---

## The steps at a glance

| # | What ships | Visible proof | Agent time | Why here |
|---|---|---|---|---|
| 1 | FastAPI skeleton, Dockerfile, `/health`, deployed | Python URL returns `{"status":"ok"}` | 45 min | Retire hosting and cold starts first |
| 2 | Config, Pydantic contracts, Supabase repository, service-token middleware | `GET /api/v1/plans` returns the existing plans | 45 min | Prove DB access and a stable shape before moving logic |
| 3 | Places + geocode + weather endpoints | A city query and a weather lookup from Python | 60 min | Cheap read paths; unblocks the form |
| 4 | Nuitee search, content merge, photos, prebook | Ten live offers and a verified INR price from Python | 120 min | The hardest port after generation |
| 5 | Plan generation, validation, labels, save | A real INR plan with correct daily figures | 120 min | The model/DB path is the product |
| 6 | Plans list/get + API types | Existing plans render through Python data | 45 min | Makes the frontend cutover mechanical |
| 7 | Excel and PDF exports | Both files open; labels and photo intact | 90 min | Independent of the UI cutover |
| 8 | Next BFF, typed client, form/hotel/download rewiring | The local site works fully through Python | 90 min | The cutover step |
| 9 | Remove server actions, direct DB and secrets; rollback test | Frontend bundle has no keys; previous deploy restores | 30 min | Close the old path safely |
| 10 | Rate limits, logging, tests, deploy, audit | Python + Vercel live with the split flow | 60 min | Harden once the split works |

**Total: ~705 minutes (~12 focused hours, realistically 2–3 working days).** The two unknowns that can invalidate the schedule are retired early: Python host timeout (Step 1/5) and Nuitee/DB access (Steps 2/4).

---

## Phase P0 — Foundation (Steps 1–2)

### Step 1 — Python skeleton, deploy and health (~45 min)

**Build:** `backend/` with `pyproject.toml` (FastAPI, Uvicorn, Pydantic v2, httpx, pydantic-settings), `app/main.py`, `/health`, a `Dockerfile`, and a `.dockerignore`. Deploy the container to the chosen host. Add `/health` to the host's health check. Do not add business logic yet.

**See:** open the Python URL — `{"status":"ok"}`. Open `/docs` and see one route. Stop/start the instance and record the cold-start time.

**Verify:** `docker build` succeeds; `curl -s <python-url>/health` → 200; host logs show the request; `curl -sI <python-url>/docs` → 200; record cold start and host request-timeout setting in `WORKLOG.md`.

**Retires:** hosting, container build, deploy path and the timeout question.

### Step 2 — Config, contracts and DB read (~45 min)

**Build:** settings from env; Pydantic models for `PlanRow`, `Plan`, `Day`, `HotelOffer`, `PhotoSet`, `PrebookResult`; a `repositories/plans.py` using the Supabase service role; `GET /api/v1/plans?limit=20` and `GET /api/v1/plans/{id}`; `X-Internal-Token` middleware (health exempt); one error shape. Add `openapi-typescript` generation to the frontend later.

**See:** call `/api/v1/plans` with the token and see the existing Paris/Darjeeling plans, including currency and hotel snapshots.

**Verify:** without the token → 401; with it → 200 and the row count matches Supabase; reading a missing ID → 404; the response contains no service key; `git grep` finds no secret; OpenAPI lists both routes. Record the row count.

**Retires:** DB connectivity, service auth, contract shape and the read path.

---

## Phase P1 — Read paths (Steps 3–4)

### Step 3 — Places, geocode and weather (~60 min)

**Build:** `GET /api/v1/places?q=` (Nuitee places, locality filter, 8-result cap, cache, Open-Meteo fallback with empty `placeId`); `services/geo.py` for the selected-place geocode; `services/weather.py` for the forecast window and `null` gaps. Port the date rules and tests.

**See:** query “Paris”, select the Nuitee result, and fetch a forecast for a future week; a date beyond the window returns `null`, not an error.

**Verify:** pytest for date bounds (including checkout = end + 1), the 8-result cap, fallback behaviour and the weather window; `curl` places → 200 with `placeId`; weather → 200 with 16-day boundary; no token → 401.

**Retires:** the input-side upstream integrations.

### Step 4 — Hotel search, content merge, photos, prebook (~120 min)

**Build:** `POST /api/v1/hotels/search` with rates by `placeId`, `maxRatesPerHotel=1`, `roomMapping=true`, currency and occupancy; merge content from `/data/hotels?hotelIds=…`; normalise offers; rank by purpose; apply the budget range only at read time; return ≤10 offers. `GET /api/v1/hotels/{id}/photos` with the 12/4 caps and public-HTTPS host check. `POST /api/v1/plans/{id}/hotel` for Prebook, currency-match enforcement and snapshot save. Port the `cachetools` 5-minute caches.

**See:** the Paris INR search returns 10 offers; open one hotel's photos; prebook the offer and see the price and verified time persisted on the plan.

**Verify:** recorded fixtures for rates/content/photos; live sandbox smoke (`places → rates → details → prebook`) with counts and prices; photo host rejection test; prebook currency mismatch refused; 10/10 deterministic ranking/budget/recommendation tests; DB row shows the snapshot.

**Retires:** the hotel path, which is the largest surface after generation.

---

## Phase P2 — Plans (Steps 5–6)

### Step 5 — Plan generation, validation and save (~120 min)

**Build:** port the prompt, JSON normalisation, Pydantic plan schema, label post-check and generic failure. `POST /api/v1/plans`: validate the request, geocode if needed, fetch weather, call the model once with the plan currency, validate the days, save the row with inputs, preferences, currency, budget and `hotel: null`. No hotel is generated. Enforce a 120 s model timeout.

**See:** create a real INR plan with a nightly budget; the response has three days, `cost` values in INR, no `hotel` field, and the weather gap label where applicable.

**Verify:** one real generation; schema rejects `hotel`, negative cost, wrong day count and empty meals; the label check prepends missing labels; a forced model failure returns the generic message and saves nothing; DB row has the expected columns; test with the current DeepSeek model and record the model/time. Gemini is optional and its quota must not block the flow.

**Retires:** the product's core server path.

### Step 6 — Plans list/get and generated API types (~45 min)

**Build:** confirm the list/get endpoints return the same shape the frontend needs; generate TypeScript types from OpenAPI into `lib/api-types.ts`; add a thin contract test that fails if a required field disappears.

**See:** the existing plan list and one plan render from a JSON dump produced by Python.

**Verify:** TypeScript generation is reproducible; contract tests pass; a fixture from the database validates against `PlanRow`; 404 and malformed-ID responses are correct.

**Retires:** the contract between Next and Python.

---

## Phase P3 — Documents (Step 7)

### Step 7 — Excel and PDF exports (~90 min)

**Build:** `GET /api/v1/plans/{id}/exports/xlsx` with `openpyxl` (text only, hotel block, notes, labels, no IDs). `GET /api/v1/plans/{id}/exports/pdf` with ReportLab A4 portrait, one hotel photo (5 s fetch, placeholder on failure), all days, labels, sandbox note, photo credit, page numbers, ISO currency codes. Stream both responses with `Content-Disposition`.

**See:** download both from Python and open them on the phone/laptop; the PDF photo is embedded and every day is present.

**Verify:** `file` → PDF/XLSX; open every PDF page; parse the workbook sheets and hotel row; scan both files for `offerId`, `prebookId` and the actual offer token → 0 matches; broken image still produces a PDF with the placeholder; INR labels use `INR` not a missing ₹ glyph.

**Retires:** document generation and the Python library risk.

---

## Phase P4 — Cutover (Steps 8–9)

### Step 8 — Next BFF, client and UI rewiring (~90 min)

**Build:** `app/api/backend/[...path]/route.ts` that forwards method, body, query, `X-Internal-Token` and `X-Request-ID`, streams the response and preserves `Content-Type`/`Content-Disposition`. `lib/api.ts` typed against the generated schema. Replace `app/actions.ts` calls and the page's direct Supabase read. Point form, hotel search, photos, prebook and downloads at the BFF. Keep the existing UI and CSS.

**See:** the full local flow through Python: create a plan, search hotels, open the gallery, verify a price, download both files. The page still loads after a refresh.

**Verify:** Playwright full flow against the Python service; server-rendered plan list; downloads through the BFF open; no direct `supabase` import remains in the page/components; Python-down test produces a labelled error and the page still renders.

**Retires:** the frontend/backend boundary.

### Step 9 — Remove the old path, keys and rollback test (~30 min)

**Build:** delete the Next server actions and old Node API routes; remove `MODEL_*`, `HOTEL_*` and `NEXT_PUBLIC_SUPABASE_*` from the Vercel frontend env; remove `lib/nuitee.ts`, `lib/generate.ts`, `lib/export.ts` and the Supabase server client from the frontend (keep shared pure UI types if needed).

**See:** the deployed preview works with only `PYTHON_API_URL` and `INTERNAL_API_TOKEN` in Next. The previous Vercel deployment restores the old flow if needed.

**Verify:** `grep` the Next build for model/hotel/Supabase service keys → 0 matches; `/api/backend/health` → 200; a rollback to the previous deployment succeeds and is recorded; no server action remains.

**Retires:** the old architecture and key exposure.

---

## Phase P5 — Hardening and live audit (Step 10)

### Step 10 — Limits, logs, tests and production (~60 min)

**Build:** per-IP rate limits (plan generations and hotel searches), request-ID logging, upstream timeout mapping (502/504), `/health` checks, a `pytest` suite in CI, and the live deployment. Keep the previous Vercel deployment.

**See:** the live site on the phone through the split flow, with the Python host healthy.

**Verify:** live places/rates/prebook/plan/export calls; 10-generation and 20-search limits return a plain 429; one forced upstream failure shows a labelled message; `pytest`, `npm test` and `npm run build` pass; live URL 200; Python `/health` 200; no key in the browser bundle; cold-start time recorded; one live PDF and XLSX opened.

**Retires:** the pilot.

---

## Cutover and rollback rules

1. Build on `feat/python-backend`; deploy Python and a Vercel **preview** first.
2. Keep `main` and the current production deployment untouched until the preview passes Steps 8–9.
3. Cut over by merging the branch and deploying; keep the prior Vercel deployment as rollback.
4. If the Python host fails after cutover, revert the frontend deployment. The database is unchanged, so the old app can still read its rows.
5. Never run both frontends writing plans as a permanent state; a short preview window is acceptable.
6. Do not delete the old Next code until Step 9's preview has passed.

---

## What we drop if the clock runs out

1. **PDF hotel photo** — keep the labelled placeholder; the PDF still opens.
2. **Gallery polish** — keep the 12/4 caps, host check and basic dialog.
3. **Excel hotel rating/stars** — keep name, address, total and verified time.
4. **OpenAPI TypeScript generation** — use the checked-in types and record the manual step.
5. **Request-ID logging** — keep basic logs; add Sentry later.
6. **10-step audit** — run 5 cases and state the smaller sample.

**Never drop:** the plan schema and label check; currency and budget validation; the generic generation failure; the hotel price/search-time labels; the sandbox note; no offer IDs/links in downloads; the service token; the no-PII rule; opening every generated PDF/Excel before calling it done.

---

## Verification, stated once

- Every step appends one line to `WORKLOG.md`: what was built → the command → what it printed.
- A Python endpoint is done only when `curl` shows the status and body, and pytest covers the edge case.
- A document is done only when it was opened and read, not when the route returned 200.
- A frontend step is done only after Playwright at 375 px and 1440 px.
- Anything not run is marked `UNVERIFIED` in `REPORT.md`.
- No secrets in git, screenshots, logs or the browser bundle.

---

## Build status — 3 December 2026

| Step | Status | Evidence |
|---|---|---|
| 1 Python skeleton + health | **PARTIAL** | Local uvicorn on 8000, health 200; Docker/host deploy not done |
| 2 Contracts + DB read | **DONE** | Pydantic models + Supabase REST read; 20 plans |
| 3 Places/weather | **DONE** | Places 200 (5); weather/date service ported |
| 4 Hotels/photos/prebook | **DONE** | 10 offers, 12+7 photos, INR prebook 152,888.43 |
| 5 Plan generation | **DONE** | 3-day INR plan, cost 3,500/day, saved |
| 6 Plans + API types | **PARTIAL** | Plans list/get done; TS types generated manually |
| 7 Excel/PDF | **DONE** | XLSX 7,466 bytes; PDF 48,818 bytes / 2 pages |
| 8 Next BFF + cutover | **DONE** | Local Next -> BFF -> Python full flow |
| 9 Old path removed + rollback | **PARTIAL** | Old Next routes/actions removed; rollback not tested |
| 10 Hardening + live audit | **NOT STARTED** | No rate limits, deploy or full audit |

The current single-app Next.js build remains live at `https://easy-travel-app-rouge.vercel.app/` on `main`. The split build runs locally on branch `feat/python-backend`.

**Known blockers to clear before deployment:** Python host request timeout, cold-start behaviour, Docker image build, and the production service-role key. The local split already runs with the publishable key, by agreement. None is a reason the split is infeasible; each is a deployment decision.
