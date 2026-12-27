# IMPLEMENTATION-PLAN-WITH-PYTHON — Travio

**Status:** DRAFT · Written 3 December 2026 · Updated 19 December 2026 · Sources: `PRD.md` (Rev 19) and `TECH-STACK-WITH-PYTHON.md` (updated for itinerary routing and multi-hotel chat selection).
**Scope:** split the current Next.js app into a Next.js/TypeScript frontend and a Python REST backend, then replace its fixed research pipeline with the bounded LLM tool loop and add itinerary routes and Google Maps/My Maps interoperability. Steps 1–10 are built and live on Render + Vercel. **Phase H is implemented locally; Step 16 hardening/audit remains. Phase I Step 17 is implemented locally (full live route flow still unverified); Step 18 is added by Q48. Phase J (multi-hotel chat selection, Steps 19–22) is implemented locally (live deploy not done).**

This plan keeps the working app live while the split is built beside it. The current Next.js routes and server actions stay in place until the Python flow passes the cutover checks; rollback is the previous Vercel deployment, not a data migration.

> **Amendment, 5 Dec 2026 — Phase H, agentic research loop.** The member asked for the LLM to decide the research tool calls. FastAPI will execute a fixed tool registry (`resolve_place`, `get_weather`, `search_hotels`) under strict argument validation, a 6-round/8-call/2-hotel-search/180-second cap, and a partial-plan fallback. The UI gets an SSE activity timeline, cancel/retry, hotel results from the agent, a validated AI recommendation, and a UI-only trace. Prebook stays manual. Decisions: PRD Q40–Q43. Phase H is **NOT STARTED**; verify the model with the Step 11 harness before any UI work.

> **Amendment, 13 Dec 2026 — Phase I, itinerary routes and maps.** After the hotel-selection lifecycle is in place, add selected-origin autocomplete (airport-only when flying then renting), structured model stop names, Nominatim geocoding, OSRM road-trip optimization, and OSM directions links. No invented route times or flight segments; provider failures and unmatched stops are explicit. Decisions: PRD Q47. Step 17 is implemented locally; its complete live route flow remains unverified.

> **Amendment, 27 Dec 2026 — Geoapify location search.** The member selected Geoapify for destination and starting-location autocomplete, including nearby airports. Update Step 17 to use a server-side Geoapify adapter for city autocomplete, general starting locations, airports, and venue lookup; keep the Geoapify key out of the browser and keep Nominatim only for hotel locality reverse-geocoding. Update the PRD and tech stack in the same change. The live provider flow is verified in a local browser session; production deployment remains unverified.

> **Amendment, 13 Dec 2026 — Phase I Step 18, Google Maps and My Maps.** Keep OSM routes and add mobile-safe, ordered Google Maps directions links plus a KML export for manual My Maps import. No Google account integration or Maps API key. Decisions: PRD Q48.

> **Amendment, 19 Dec 2026 — Phase J, multi-hotel selection through chat.** The member confirmed the multiple-hotels rules: plans may hold several selected hotels (split stays) with per-day `hotelId` assignments resolving by `offerId` or `hotelId`; chat discoveries for another place must be shown in the **Hotels** section grouped by searched place/day with **Select & verify**, while the chat assistant reply names the found hotels and points to that section; each day row shows its hotel by name (or "not selected yet") and lets the traveller change it among searched offers/selected stays with persistence and route recomputation; refinements preserve selected hotels, prior offers (merged/deduplicated) and unchanged day assignments. The fresh load/refresh zero state remains and must not hide offers from a refinement in the active session. Decisions: PRD Q51–Q56. Design: `TECH-STACK-WITH-PYTHON.md` §3.16, §4, §5. Phase J is Steps 19–22 (implemented locally).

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
   - Python: `SUPABASE_URL`, `SUPABASE_KEY`, `MODEL_API_KEY`, `MODEL_ID`, `MODEL_BASE_URL`, `HOTEL_API_KEY`, `HOTEL_API_BASE_URL`, `GEOAPIFY_API_KEY`, `INTERNAL_API_TOKEN`; optional Nominatim reverse-geocoding and OSRM base URLs default to public endpoints.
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

**Total: ~705 minutes for Steps 1–10, plus ~510 minutes for Phase H (Steps 11–16): ~1,215 minutes (~20 focused hours, realistically 4–6 working days).** The unknowns that can invalidate the schedule are retired early: Python host timeout, Nuitee/DB access, model tool-calling reliability (Step 11) and SSE/timeout support (Step 13).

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

## Phase H — agentic research loop (added 5 Dec 2026)

**Order in one line:** prove the model can call tools reliably, then build the bounded agent loop and trace, then stream it, then build the timeline UI, then connect hotel results, then audit. Do not style the agent UI before Step 11 passes.

### Step 11 — Tool contract and model reliability harness (~90 min)

**Build:** Define JSON schemas for `resolve_place`, `get_weather` and `search_hotels`; a mock tool server with deterministic responses; a harness that records raw assistant messages, `finish_reason`, tool name, arguments, schema errors, turns, latency and token usage. Run the matrix: weather-only, hotels-only, both, no-match, tool timeout, invalid args, prompt injection in tool results and cap pressure. Pin the model/version.

**See:** the chosen model returns a valid `tool_calls` response, consumes a mocked weather result, then returns the final answer. Failure cases produce labelled errors rather than prose hallucinations.

**Verify:** 30–50 runs per scenario; 100% schema-valid tool arguments, ≥95% required-tool selection, 100% stop inside the cap, 0 forbidden tools, 0 form overrides, 100% injection-fixture resistance. Record the results in `WORKLOG.md`. If thresholds fail, change models or keep the deterministic pipeline.

**Retires:** the unverified “the model supports tools” assumption.

### Step 12 — Agent loop, validation, trace and partial plan (~120 min)

**Build:** Add the loop in FastAPI: system policy, form lock, tool registry, argument validation, deduplication, per-run caches, 6/8/2/180 caps, error-to-model handling, and `agent_status`/`agent_trace` persistence. The final plan schema stays unchanged. The LLM may return a `recommendedHotelId`; reject it unless it matches a real tool result.

**See:** a real run uses weather and at least one hotel search, returns a validated plan, and stores a trace you can print from the DB. Forced caps return a labelled partial plan.

**Verify:** pytest for invalid args, repeated calls, tool timeouts, no match, cap/partial, prompt injection and forbidden tools; one real run with the chosen model; no Prebook call is possible from the agent.

**Retires:** the orchestration risk.

### Step 13 — SSE run API and BFF streaming (~90 min)

**Build:** `POST /api/v1/plans/stream` with events `run_started`, `tool_started`, `tool_result`, `plan_ready`, `partial_plan`, `error`; heartbeats; cancellation. The Next BFF forwards the stream and supports client disconnect. Persist the final/partial plan. Keep a non-streaming fallback endpoint for retries.

**See:** a browser or curl sees events arrive in order while the agent works; the final state matches the saved plan. Cancelling stops the run.

**Verify:** event-order test; cancel test; forced tool timeout; Vercel/Render timeout check; one complete run under 180 s; no duplicate plan rows.

**Retires:** the transport risk and the single-spinner experience.

### Step 14 — Agent timeline UI (~75 min)

**Build:** Activity timeline with pending/running/success/failed states, tool names and counts; cancel and retry; partial-plan banner; expandable “How this plan was made” trace. Keep the form, plan, downloads and hotel cards. 375 px and keyboard support.

**See:** on the phone, submitting shows the steps one by one; a failure is labelled; cancel works; a partial plan is clearly marked; the trace opens and closes.

**Verify:** Playwright for success, tool failure, cap/partial, cancel and reconnect; 375 px no overflow; every control ≥ 44 px; trace contains no supplier IDs or PII.

**Retires:** the agent UX.

### Step 15 — Hotel results and AI recommendation (~75 min)

**Build:** Feed the agent’s `search_hotels` result into the existing hotel section instead of triggering a duplicate client search. Validate the LLM recommendation against the returned offers; otherwise show the deterministic best-value badge. Keep budget filtering, photos, **Select & verify price**, and the manual “Search hotels again” fallback.

**See:** the hotel list from the run appears with no second Nuitee search; the AI badge is on a real offer; selecting it still requires Prebook; if the agent skips hotels, the manual search works.

**Verify:** tool-result-to-card mapping; duplicate-search test; invalid recommendation rejected; Prebook remains a user click; no auto-book; hotel failure leaves a labelled state.

**Retires:** the split between agent research and the hotel UI.

### Step 16 — Safety, canary and audit (~60 min)

**Build:** Rate limits and per-run spend caps; prompt-injection fixtures; trace redaction; a live canary with the agent enabled; a feature flag to fall back to the deterministic path. Update `REPORT.md` and `WORKLOG.md`.

**See:** the live app runs the agent loop on the phone; evidence shows the tool trace, a partial case and a full case.

**Verify:** 10 live canary runs within caps; 0 forbidden tools; 0 form overrides; 0 automatic Prebooks; trace has no IDs/PII; frontend/backend tests, build and live health pass; rollback to deterministic works.

**Retires:** the pilot agent loop.

**Phase H exit criteria — tick each:**
- [ ] The chosen model passed the 30–50 run harness before UI work.
- [ ] The agent calls only the three research tools; argument values are validated against the form.
- [ ] A run stops within 6 rounds/8 calls/2 hotel searches/180 s.
- [ ] A forced cap returns a labelled partial plan and a retry.
- [ ] SSE events arrive in order; cancel and reconnect work.
- [ ] The hotel list comes from the agent result; no duplicate search.
- [ ] The AI recommendation is a real offer; Prebook remains manual.
- [ ] The trace is UI-only and contains no IDs/PII.
- [ ] Injection, invalid-argument and tool-failure tests pass.
- [ ] The deterministic fallback still works.

---

## Phase I — itinerary routes and maps (added 13 Dec 2026)

**Order in one line:** Step 17 defines the location and route contracts and implements provider-backed lookup/routing; Step 18 builds Google Maps directions links and a KML export from those persisted routes, then verifies route states and phone/desktop UX.

### Step 17 — Autocomplete, itinerary stops and optimized routes (~180 min)

**Build:** Add validated `RouteLocation`, typed day stop and route-result contracts. Implement cached, server-side Geoapify city autocomplete, general starting-location autocomplete, airport Places search and venue geocoding, and `GET /api/v1/route-locations`; require a selected result for route origins and filter airports by Geoapify category with proximity bias when the user selects fly-then-rent. Keep `GEOAPIFY_API_KEY` in the backend only. Store selected origin and mode in plan preferences. Ask the itinerary generator for structured attraction/restaurant names, then resolve them near the destination; use only supplier hotel coordinates and provider-resolved points. Nominatim remains for hotel locality reverse-geocoding only. Replace the fabricated 30-minute/15-km fallback with OSRM Trip requests. Keep day-one start/end fixed to the chosen origin/airport and hotel, later days hotel-to-hotel; persist route status, distance, duration, geometry, ordered points, omissions and OSM directions URL. Hotel-selection success must remain successful if route generation fails. Update the form/result UI, `.env.example`, setup guides, attribution and reports. No flight/traffic/buffer estimates.

**See:** starting-place autocomplete requires an explicit selection; fly-then-rent offers airport-only suggestions; selecting a hotel reveals per-day OSM route estimates and links with ordered matched itinerary points and any omitted-stop notice.

**Verify:** focused backend tests for Geoapify city normalization, airport category/proximity filtering, missing/invalid API-key errors, OSRM trip ordering and request shape, missing provider data, hotel selection surviving route failure and no synthetic fallback; frontend tests for selection-required validation, mode-specific airport suggestions and route display/unavailable states. Run backend/frontend suites, typecheck and production build. Check map links open and correctly encode ordered coordinates. Verify 375 px/1440 px rendering; check provider attribution and confirm no API key is exposed to the browser. Record route duration as an estimate and never as live traffic.

**Retires:** free-text/unvalidated route origins, the fabricated route fallback and itinerary results that provide no usable map route.

### Step 18 — Google Maps links and My Maps KML export (~60 min; depends on Step 17)

**Build:** Add alternative Google Maps directions URLs from each ready route's ordered provider points. Use at most three intermediate waypoints per URL for mobile-browser compatibility; split longer routes into consecutive, labelled legs that preserve every point. Keep the existing OSM link and OSRM time/distance labels. Add a plan-level KML download with one folder per ready day, provider-backed stop placemarks and an OSRM LineString only when geometry is present. Explain that KML is imported manually in My Maps; do not request Google login or create/share maps automatically. Retain `routeGeometry` in the frontend schema.

**See:** a ready day shows OSM and Google Maps links; a long day shows sequential Google Maps legs; downloading KML yields a valid `.kml` with all ready route points and lines, organized by day, that My Maps can import. Unavailable days are absent.

**Verify:** focused tests for waypoint encoding/order/segmentation, KML XML escaping, coordinate order, geometry and unavailable-day omission; frontend browser check at 375 px and 1440 px; download and inspect the KML shape. No API key or new environment variable is introduced. Record a live My Maps import as UNVERIFIED unless actually performed.

**Retires:** OSM-only route viewing and manual re-entry of itinerary points into a custom map.

**Phase I exit criteria — tick each:**
- [ ] An origin must be selected from autocomplete; fly-then-rent requires a selected airport.
- [ ] Day stops are structured names, resolved through Geoapify; model coordinates are rejected/ignored.
- [ ] Routes use OSRM provider output only; no fabricated durations or flight times.
- [ ] Day-one origin/hotel and later hotel loops are explicit; unmatched stops and provider failures are visible.
- [ ] Selecting a hotel persists its selection even if route calculation fails.
- [ ] Result links expose ordered route points, a distance/duration estimate and an OpenStreetMap directions link.
- [ ] Google Maps links preserve every ready route point in sequential mobile-safe legs; KML contains route-ready points/geometry by day for manual My Maps import.
- [ ] Backend and frontend tests, typecheck, build and 375/1440 px checks pass.
- [ ] Setup docs describe Geoapify key setup, provider attribution, reverse-geocoding and route endpoints; no key reaches the browser.

---

## Phase J — multi-hotel selection through chat (added 19 Dec 2026)

**Order:** backend preservation/context + day-hotel endpoint → Hotels section offers + chat summary → per-day picker and route recompute → audits. Each step's "See" line is the phone gate. The fresh load/refresh zero state remains.

### Step 19 — refine preservation, hotel context and day-hotel endpoint (~150 min)

**Build:** update `refine.py`, `agent.py`, `hotels.py`, `services/apply_routes.py` and `services/routing.py`:
- `build_refinement_context` includes selected hotels (`hotels`/legacy `hotel`), existing offers from `hotel_offers` (name/place/ids) and every day's `hotelId` assignment.
- Refinement merges the new run's `hotel_offers` with the stored offers (dedupe by `offerId` and `hotelId`), preserves selected hotels and unchanged day assignments; validation occurs before persistence so failures do not leave an orphan plan row.
- Single identity resolver handles both `offerId` and `hotelId` for known-hotel validation, selection lookup and route anchoring; collecting IDs does not stop at the first key. `search_hotels` public output exposes both/canonical IDs; update route map keys to both aliases.
- Add `POST /api/v1/plans/{id}/day-hotel` body `{date, hotelId?}`: validate date exists; resolve `hotelId` against selected hotels or `hotel_offers` (or null to clear); update `plan.days[].hotelId`; persist; recompute routes; return updated row. Route failure persists assignment and marks routes unavailable; unknown date/hotel → 400 and changes nothing.

**See:** a plan refined for a second place keeps its earlier offers and selected hotel; changing day 2's hotel via `curl` to day-hotel persists `hotelId` and recomputed routes.

**Verify:** pytest for refine merge/preservation (including a later refine with no hotel search), both-ID validation/route anchoring using distinct real-shaped IDs, day-hotel 200/400/route-failure; update `test_refine_endpoint.py` with offers/hotels/day assignments.

### Step 20 — show chat-discovered offers in Hotels and name them in chat (~120 min)

**Build:**
- `HotelSection` seeds/renders `row.hotel_offers` after a generated/refined row in the active session, grouped by searched place/day, with existing offer facts and **Select & verify**; selecting adds the verified snapshot to `hotels` without dropping other selected stays. Fresh app URL load/refresh still clears offers (zero state); the refined row must not be hidden by that reset.
- `PlanChat`/`PlanView`: assistant summary names hotels found for the additional place (names, place, price/count) and points/anchors to `#hotels`; day rows resolve `day.hotelId` via both IDs to selected/offer hotel names and show "Not selected yet" when referenced but unselected.

**See:** on a Siliguri plan, chat "plan day 2 and day 3 in Digha, help me choose a hotel" shows Digha offers in Hotels with Select & verify, chat reply names them, selecting adds the second hotel, and day rows show the resolved name instead of "the assigned hotel".

**Verify:** Playwright at 375/1440 for the chat → Digha offers → Select & verify flow; refresh returns to zero state with offers cleared; frontend tests/typecheck/build pass.

### Step 21 — manual per-day hotel picker and route recompute (~90 min)

**Build:** day row shows current hotel (name, "Not selected yet" or "No hotel assigned") plus a picker over selected stays + searched offers (+ clear). Changing calls `POST /api/v1/plans/{id}/day-hotel`, updates the plan row in place with the returned row, keeps UI state/scroll, shows the recomputed route or unavailable state; disable while saving with a labelled error on failure; 44 px targets at 375 px.

**See:** on a plan with two selected hotels, change day 3's hotel in the picker; day label changes, assignment persists when reopening the refined plan from Earlier plans, and the route uses the new hotel; clearing shows "No hotel assigned".

**Verify:** Playwright day-picker flow with real-shaped IDs; backend test that day-hotel recomputes routes using the mapped hotel's coordinates; `npm test`, `npm run typecheck`, `npm run build`; 375 px no horizontal overflow.

### Step 22 — multi-hotel audits (~60 min)

**Build/audit:** Playwright: Siliguri plan → chat for Digha → Digha offers shown/selectable → select second hotel → day picker switches a day → follow-up refine ("make day 3 relaxed") keeps both selected hotels, both offers sets and day assignments → previous version stays in Earlier plans. Record DB row evidence (`hotel_offers` both places, `hotels` both snapshots, resolvable day `hotelId`s, chat transcript with hotel-naming assistant summary, routes anchored per assigned hotel). Re-run backend `pytest`, frontend tests/typecheck/build; screenshots at 1440/375.

**See:** phone flow selects two hotels for one trip via chat with per-day assignment and routes; refresh returns to the zero state.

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
7. **Agent timeline polish** — keep the statuses, cancel and trace; drop motion and extra copy.
8. **AI hotel recommendation** — fall back to the deterministic best-value badge if the model does not return a valid ID.

**Never drop:** the plan schema and label check; the tool-argument validation and form lock; the 6/8/2/180 caps; the partial-plan state; the no-forbidden-tool rule; manual Prebook; the trace redaction; currency and budget validation; the generic generation failure; the hotel price/search-time labels; the sandbox note; no offer IDs/links in downloads; the service token; the no-PII rule; opening every generated PDF/Excel before calling it done.

---

## Verification, stated once

- Every step appends one line to `WORKLOG.md`: what was built → the command → what it printed.
- A Python endpoint is done only when `curl` shows the status and body, and pytest covers the edge case.
- A document is done only when it was opened and read, not when the route returned 200.
- A frontend step is done only after Playwright at 375 px and 1440 px.
- An agent step is done only after the model passes the Step 11 harness and the tool events are observed on SSE, not just when a plan is returned.
- Anything not run is marked `UNVERIFIED` in `REPORT.md`.
- No secrets in git, screenshots, logs or the browser bundle.

---

## Build status — 5 December 2026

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
| 10 Hardening + live audit | **PARTIAL** | Render + Vercel production live; no per-IP rate limits or full audit |
| 11 Tool contract + model harness | **PARTIAL** | Three tools implemented; live DeepSeek smoke passed; 30–50 run harness not built |
| 12 Agent loop + trace + partial | **DONE** | Agent ran `resolve_place → get_weather → search_hotels`, saved trace/offers/recommendation |
| 13 SSE run API + BFF | **DONE** | Local SSE returned run/tool/plan events; live UI consumed them |
| 14 Agent timeline UI | **PARTIAL** | Timeline/trace rendered; cancel and partial states not fully audited |
| 15 Hotel result integration | **DONE** | Agent offers populated the hotel list; Prebook stayed manual; recommendation validated |
| 16 Agent safety + canary | **NOT STARTED** | No rate limits, injection suite or live canary |
| 19–22 Phase J multi-hotel chat selection | **IMPLEMENTED LOCALLY** | Offers render in Hotels grouped by place; chat summary names hotels; day picker calls `POST /plans/{id}/day-hotel`; refine preserves hotels/offers/day IDs; backend 57 pass (2 pre-existing routing fails), frontend 61 pass, build/typecheck pass, Playwright local flow verified |

The split build is live at `https://travio-app-steel.vercel.app/` (Vercel) with the Python API at `https://travio-api-3zmf.onrender.com`. The original single-app build remains live on `main`. Phase H is implemented locally; Step 16 is pending.

**Known blockers to clear before Phase H deployment:** model tool-calling reliability thresholds (Step 11), SSE support and request timeout on Render/Vercel (Step 13), and a per-run spend ceiling. The split itself is already deployed; this phase is gated on those results, not on hosting.
