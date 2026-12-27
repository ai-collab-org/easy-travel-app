# TECH-STACK-WITH-PYTHON — Travio

**Status:** DRAFT, v10 · Written 3 December 2026 · Updated 20 December 2026 · Inputs: `PRD.md` (Rev 20) and **100 users**.
**Scope:** Travio is a Next.js/TypeScript frontend plus a Python REST backend; the split is live at `https://travio-app-steel.vercel.app` with the API on Render. This revision adds Google Maps directions links and a KML export for Google My Maps alongside the existing OpenStreetMap routing, and the amended multiple-hotels / chat-discovered offer rules.
**Implementation:** `IMPLEMENTATION-PLAN-WITH-PYTHON.md` — Steps 1–10 are built; **Phase H is implemented locally through Step 15; Step 16 safety/audit remains; Phase J (multi-hotel chat selection, Steps 19–22) is implemented locally**.

This document answers one question: **what do we build the split version with, and why that?** Every choice is paired with the constraint that forced it. Where a choice is only a preference, it is labelled as one.

> **Decision: pilot project, no user authentication.** The member accepts that plans are anonymous and the API is open to anyone who can reach it. This is a deliberate pilot trade-off, not an oversight. The mitigation is a Next.js server-side BFF plus rate limiting and provider spend caps. It is not a security boundary against a determined caller.

> **Amendment, 5 Dec 2026 (agentic research loop).** The LLM chooses the research tools; FastAPI executes a fixed registry (`resolve_place`, `get_weather`, `search_hotels`) with validated arguments and a 6-round/8-call/2-hotel-search/180-second cap. Results return to the model until the plan is ready or the cap produces a labelled partial plan. A UI-only trace is shown over SSE; Prebook stays manual. PRD Q40–Q43.

> **Amendment, 27 Dec 2026 (Geoapify location autocomplete).** Destination-city autocomplete, starting-location search, nearby-airport search, and venue lookup use Geoapify through FastAPI; the browser never receives its API key. City search is restricted to city results; airport search uses Geoapify Places categories with destination proximity bias. The existing Nominatim use is limited to reverse-geocoding hotel locality labels. OSRM still returns approximate road-stop ordering, geometry, distance and duration. Location suggestions carry Geoapify/OpenStreetMap attribution. Q47 is updated.

> **Amendment, 13 Dec 2026 (itinerary routes and maps).** The traveller selects an origin, or an arrival airport for fly-then-rent; after hotel selection the backend routes each day through the selected hotel and provider-geocoded itinerary stops. The flight is not routed or timed. Maps open as OpenStreetMap directions links; no tile service is embedded in Travio. Public services are best-effort and have no SLA. Q47.

> **Amendment, 19 Dec 2026 (multiple hotels / split stays and chat-discovered offers).** PRD Q20 as amended and Q51–Q56 allow a plan to store several selected hotels (`hotels` list, legacy `hotel` mirrors the first) with a per-day `hotelId` (either `offerId` or `hotelId`) that binds when that hotel is selected. A chat refinement may call `search_hotels(place=...)` for an additional place; the returned offers are merged with existing `hotel_offers`, shown in the **Hotels** section grouped by searched place/day with **Select & verify**, and named in the chat assistant reply. The traveller can change any day's hotel among searched offers/selected stays through a new `POST /api/v1/plans/{id}/day-hotel` endpoint, which persists the assignment and recomputes routes. Refinements preserve selected hotels, prior offers and unchanged day assignments (context includes them). A fresh app load/refresh keeps the zero state; offers from a refinement in the active session must not be hidden by it. Design: §3.16; data model §5; API §4.

> **Verified facts from the current build.** Nuitee sandbox endpoints (places, hotels, rates, prebook, hotel details) were exercised on 1 Dec 2026; rates/prebook work in INR, USD, CAD, AUD and EUR. The split is live at `https://travio-app-steel.vercel.app` with the Render API at `https://travio-api-3zmf.onrender.com`. The current DeepSeek model passed a two-turn tool-call smoke test on 5 Dec (valid `get_weather` call, then used the result), but not the full reliability harness. Anything not verified is marked `UNVERIFIED`.

---

## 0. The scale, in one line

100 users, roughly 3 plans each, is **~300 generations a month**, a few hundred hotel searches and prebooks, and a few hundred downloads. The split adds one network hop and one service to operate; it does not change the load. The stack is chosen for a pilot, not for web scale.

---

## 1. Constraints and assumptions

| # | Constraint | What it rules out |
|---|---|---|
| C1 | **100 users**, pilot scale | Queues, Redis clusters, Kubernetes, multi-region |
| C2 | **One screen, no accounts, anonymous plans** (PRD Q1/Q4) | User tables, sessions, login, per-user permissions |
| C3 | **Two live integrations: weather and hotels** (PRD Q2) | A third live source and an aggregation platform |
| C4 | **Structured plan** with one or more selected hotels (split stays allowed), per-day hotel references, daily estimates in the plan currency, nightly budget (PRD Q5, Q20, Q36, Q37, Q51–Q56) | Unvalidated free-text output |
| C5 | **Frontend is Next.js + TypeScript; backend APIs are Python** | Moving UI logic into Python; a Python-rendered frontend |
| C6 | **No user auth for the pilot** (member decision, 3 Dec) | A claim that the service is secure; storing PII |
| C7 | **One Supabase project** | Separate dev/staging databases |
| C8 | **Free tier until proven otherwise** | Anything whose free tier is a short trial |
| C9 | **Hotel facts must be live** (PRD Q20–Q22) | Invented names, prices or availability |
| C10 | **No booking, payment or guest data** (PRD Q22) | Booking endpoints, payment SDKs, guest PII |
| C11 | **Two deployables:** Next on Vercel, Python on a separate host | A single Next deployment owning all server logic |
| C12 | **LLM chooses research tools; FastAPI executes** (PRD Q40) | LLM direct API calls, arbitrary endpoints, unbounded loops |
| C13 | **Prebook and booking stay manual** (PRD Q42) | Agent prebook/booking tools |
| C14 | **Trace is UI-only** (PRD Q42) | Supplier IDs/PII in Excel/PDF or logs |
| C15 | **Every route point and duration must be provider-backed** (PRD Q47) | Free-text geocoding, invented coordinates/times, auto-selecting a hotel, claiming flight/traffic duration |
| C16 | **Google map views consume the saved provider-backed route** (PRD Q48) | A new Google routing dependency, API key, automatic Google-account access, omitted stops, or confusing Google's recalculated times with OSRM estimates |

**Assumptions**

- A1. The Python service can be reached over HTTPS from Vercel and, if the direct mode is chosen, from the browser.
- A2. The chosen Python host allows a request to run long enough for the 180-second agent run and supports streaming. If it does not, use a background job + SSE subscription.
- A3. The existing Supabase `plans` schema is the source of truth; the split does not add tables in the first cutover.
- A4. Nuitee sandbox terms still permit this pilot; a live key is still required for real prices.
- A5. There is no secret in the browser. The Python URL and service token live only in Next's server environment.
- A6. The current Next implementation stays deployable until the Python flow passes the cutover checks; rollback is a Vercel redeploy, not a data migration.
- A7. The agent model is verified for tool calling before Phase H UI work; a successful one-shot response is not proof.

---

## 2. Architecture

```mermaid
flowchart LR
  B[Browser<br/>Next.js UI] -->|same-origin /api/backend/*| N[Next.js on Vercel<br/>BFF + UI]
  N -->|REST + X-Internal-Token| P[FastAPI<br/>Python service]
  P -->|service role| S[(Supabase Postgres)]
  P -->|places, rates, photos, prebook| H[Nuitee Connect]
  P -->|forecast + geocode| W[Open-Meteo]
  P -->|autocomplete + venue geocode| GA[Geoapify]
  P -->|hotel locality reverse geocode| G[Nominatim / OpenStreetMap]
  P -->|route optimization + durations| R[OSRM]
  P -->|tool schemas + results| M[LLM provider]
  M -->|tool_calls| P
  P -->|SSE events| N
  H -->|public photo URLs| B
  N -->|server-side fetch for SSR| P
```

**Request flow**

1. The browser calls its own Next origin. No Python URL, key or CORS rule is needed in the browser.
2. Next route handlers under `/api/backend/[...path]` forward the request to FastAPI with `X-Internal-Token`, a request ID and the original method/body. Binary responses are streamed through with their `Content-Type` and `Content-Disposition`.
3. Next server components fetch `PYTHON_API_URL` directly for the initial page; they do not use the browser BFF.
4. FastAPI owns all validation, Supabase reads/writes, the tool loop, Nuitee calls and document generation. The model emits tool calls; it never calls an upstream directly.
5. Hotel photos remain **direct supplier URLs in the browser**. Python returns whitelisted URLs, not image bytes, except for the single photo embedded in a PDF.
6. Agent events are streamed over SSE from FastAPI through the BFF; the final/partial plan is persisted.
7. Downloaded files are produced by Python and streamed back through the BFF.
8. Starting places, resolved itinerary stop coordinates, optimized road times and OpenStreetMap directions links are served by FastAPI; Geoapify and OSRM are called server-side. Nominatim is used only for reverse-geocoding hotel locality labels. The frontend builds Google Maps directions links from ordered route points and creates a KML download for manual My Maps import; neither requires a Google API key.

**Why the BFF rather than direct browser → Python**

- No CORS preflight, no exposed Python host, no service token in the browser.
- One place to add rate limits, request IDs and error mapping.
- The frontend can keep same-origin download links.
- Cost: one extra hop. At this scale, negligible.
- Direct browser → Python remains possible; then FastAPI needs explicit CORS allowlisting and per-IP rate limits. It is not the default.

---

## 3. Stack decisions

### 3.1 Frontend — Next.js App Router + TypeScript

- **Forced by:** C5 and the existing UI. The current sectioned form, plan view, hotel list, photo dialog and download buttons are reused.
- **Keep:** React 19/Next 16 as installed, the repo's CSS, Fraunces/Public Sans, Zod client validation, native `<dialog>`, no component kit.
- **Change:** remove server actions and direct Supabase access; add a typed API client and BFF proxy; keep the form's UX and IDs.
- **Rejected:** rewriting the UI in Python/Jinja (loses the existing design and client behaviour); a separate React SPA build (two frontends for no gain).

### 3.2 Backend — Python 3.12 + FastAPI

- **Forced by:** C5 and the need for a typed REST contract with async I/O.
- **Choice:** FastAPI + Uvicorn, Pydantic v2, `httpx` for every upstream call, `python-dotenv` only for local development. Deploy as a Docker image on Render, Fly.io or Railway.
- **Why FastAPI:** native OpenAPI, Pydantic request/response models, async handlers for slow hotel/model calls, and a small dependency surface. It maps cleanly to the existing TypeScript endpoints.
- **Rejected:**
  - **Flask** — workable, but manual validation and no OpenAPI by default.
  - **Django/DRF** — an ORM, admin and auth surface the pilot does not need.
  - **Vercel Python functions inside the Next project** — possible, but mixes runtimes and ties a long-running API to the frontend deployment. A separate service is easier to reason about and roll back.

### 3.3 API contract — versioned REST + OpenAPI

- **Forced by:** C4/C5 and the split. The frontend and backend must agree without sharing a runtime.
- **Choice:** `/api/v1`, JSON only, Pydantic models as the source of truth, OpenAPI at `/openapi.json`, and a small generated TypeScript type file (`openapi-typescript`) checked into the frontend. The plan JSON stays the same shape as today.
- **Errors:** one shape, `{"error":{"code":"...","message":"..."}}`, with HTTP 400 for validation, 404 for missing, 502/504 for upstream failure. The frontend shows the message; it never parses upstream error text.
- **Date/currency contracts:** ISO dates (`YYYY-MM-DD`), ISO-2 nationality, one of `USD|INR|CAD|AUD|EUR`, amounts as numbers plus a currency code.
- **Rejected:** GraphQL (a new schema and client for five endpoints); sharing TypeScript types across languages (not possible without codegen); unversioned endpoints (a cutover change would break the UI).

### 3.4 Database — Supabase Postgres, Python-owned

- **Forced by:** C7 and the existing data.
- **Choice:** keep the existing `plans` table and columns. Python uses the **service-role key** in production and a small repository module; the frontend no longer receives a Supabase key. For the local pilot, with the member’s agreement, it uses the existing publishable key server-side because the current anon policies allow the required reads/writes. Migrations stay as SQL files in the repo and are applied to the single project.
- **Client:** `supabase-py` (service role) behind a repository interface. If its calls block the FastAPI event loop, run them in `asyncio.to_thread`; a later alternative is `asyncpg` against the Supabase pooler.
- **RLS:** RLS stays on, but the service role bypasses it. Do not add anon policies for the new API; the browser has no direct DB access.
- **Rejected:**
  - Keeping browser reads with the publishable key — defeats the split and keeps a second data path.
  - A second database or an ORM with migrations — unnecessary for one table.
  - SQLite — wrong operational shape for a deployed service.

### 3.5 Model — one OpenAI-compatible adapter

- **Forced by:** C4 and the existing prompt/schema. The current app uses `deepseek-chat`; a Gemini key is available but its free-tier quota is separate and can be exhausted.
- **Choice:** the official `openai` Python SDK with `base_url`, `api_key` and `model` from env, plus a tool-calling adapter that sends JSON schemas and handles `tool_calls` / `tool` messages. It works with DeepSeek and Gemini's OpenAI-compatible endpoint.
- **Model choice:** configurable and pinned. The current `deepseek-chat` passed a two-turn smoke test; it must pass the Phase H harness before the UI is built. `gemini-3.5-flash-lite` is an option when quota is available. Do not hard-code a provider.
- **Reliability gate:** 30–50 runs per scenario; 100% schema-valid args, ≥95% required-tool selection, 100% stop inside the cap, 0 forbidden tools, 0 form overrides, 100% injection-fixture resistance.
- **Rejected:** one-shot prompting for orchestration; a model without verified tool calling; streaming an unvalidated final JSON.

### 3.6 Upstream clients — Nuitee, Open-Meteo, model

- **Nuitee:** base `https://api.liteapi.travel/v3.0`, `X-API-Key`, `httpx.AsyncClient` with per-call timeouts (places 8 s, rates 15 s, content 10 s, details 10 s, prebook 20 s). Reuse the existing merge rule: rates responses do not carry hotel content, so merge `/data/hotels?hotelIds=…`.
- **Photos:** `/data/hotel?hotelId=…`, cap 12 hotel + 4 room photos, allow only public HTTPS supplier hosts, return URLs.
- **Weather:** Open-Meteo forecast and geocoding with a 5 s timeout; days outside the 16-day window are `null`, labelled.
- **Model:** one call, timeout 120 s; no retries on validation failure.
- **Caching:** `cachetools.TTLCache` in process (5 minutes) keyed by the full request (including currency and occupancy). This is per instance; acceptable for a pilot. Redis is a later option.
- **Rejected:** putting an API gateway in front of three upstreams; a queue for hotel searches (the UI needs an immediate list).

### 3.7 Documents — `openpyxl` and `ReportLab`

- **Forced by:** PRD Q29–Q32 and the existing downloads.
- **Excel:** `openpyxl` (text-only, two sheets, hotel block, notes, labels, no offer IDs).
- **PDF:** `ReportLab` A4 portrait, text plus exactly one selected-hotel image. Fetch the image with `httpx` (5 s timeout), embed via `ImageReader`, and draw the labelled “Hotel photo unavailable” box on failure. Use ISO currency codes (`INR 3,500`) because the standard PDF font has no ₹ glyph.
- **Rejected:**
  - **WeasyPrint** — system libraries and font dependencies make serverless/container deploys brittle.
  - **Puppeteer/headless Chrome** — heavy and unnecessary for text plus one image.
  - **python-docx** — not the requested format.
- **Shape:** the PDF is a snapshot; it carries the search/verified time, the estimate/exclusion labels, the sandbox note and the photo credit. No booking links or supplier IDs.

### 3.8 Validation and business rules — Pydantic v2

- **Forced by:** C4 and the current Zod rules. The Python service must re-check everything; the browser is not trusted.
- **Models:** `Place`, `CreatePlanRequest`, `Plan`, `Day`, `HotelOffer`, `HotelSnapshot`, `PhotoSet`, `PrebookResult`.
- **Rules to port exactly:** 1–5 rooms, 1–9 guests, rooms ≤ adults, ages 0–17, dates inside the PRD window, checkout = end + 1, budget `0 ≤ min ≤ max` with max > 0, one of five currencies, no free-text preference.
- **Labels:** the same deterministic post-check as the current app. A missing required label is prepended in code, not left to the model.
- **Rejected:** relying on the model's schema; regex-repairing malformed JSON; duplicating rules only in Next.

### 3.9 No user authentication — pilot decision

- **Decision:** no accounts, no login, no user tokens. Plans are anonymous, as in the PRD.
- **Consequences:** anyone who can reach the Python API can create, read, update or delete plans and spend the model/Nuitee quota. The BFF hides the Python host but is not a security boundary.
- **Guardrails, still required:**
  - `X-Internal-Token` between Next and Python (service-to-service only; not a user auth claim).
  - Per-IP rate limits in FastAPI (for example 10 plan generations/hour and 20 hotel searches/hour; tune after measurement).
  - Hard spend caps in the model and Nuitee dashboards.
  - CORS closed unless direct browser mode is deliberately enabled.
  - No guest PII, no payment data, no booking endpoint.
- **Rejected for the pilot:** OAuth, magic links, per-user plan ownership. Adding them later is a product change, not a config toggle.

### 3.10 Deployment — two services

- **Frontend:** Vercel, existing project, existing domain.
- **Backend:** a Docker container on Render/Fly/Railway with:
  - `/health` returning `{"status":"ok"}`.
  - one always-available instance if the free tier sleeps too aggressively; otherwise accept the first-request cold start.
  - a host request timeout above the longest model call (ideally 300 s). If the host caps requests below that, plan generation must move to a background job before cutover.
- **Environment:**
  - Next server: `PYTHON_API_URL`, `INTERNAL_API_TOKEN`; no model, hotel or Supabase keys.
  - Python: `SUPABASE_URL`, `SUPABASE_KEY`, `MODEL_API_KEY`, `MODEL_ID`, `MODEL_BASE_URL`, `HOTEL_API_KEY`, `HOTEL_API_BASE_URL`, `GEOAPIFY_API_KEY`, `INTERNAL_API_TOKEN`, optional `SENTRY_DSN`.
  - Optional service overrides: `NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org` (hotel locality reverse geocoding) and `OSRM_BASE_URL=https://router.project-osrm.org`; Geoapify autocomplete requires its backend-only API key.
- **Release order:** deploy Python, verify `/health` and one read-only endpoint, then deploy Next. Keep the previous Vercel deployment as rollback.
- **Rejected:** a monorepo deploy that rebuilds both on every push without separate health checks; one host running Next and Python under a process manager (more moving parts than two managed services).

### 3.11 Observability

- **Choice:** structured JSON logs with `request_id`, route, duration and upstream status; no plan text, no API keys. One `X-Request-ID` generated in Next, forwarded to Python and returned in errors.
- **Later:** Sentry for both services. For the pilot, logs plus the existing generic failure message are enough.
- **Rejected:** a full tracing stack for 100 users.

### 3.12 Testing

- **Python:** `pytest` + `pytest-asyncio`; `respx` to mock Nuitee/Open-Meteo/model HTTP. Unit tests for date rules, occupancy, currency/budget filtering, recommendation, normalisation, label check, workbook and PDF builders.
- **Contract:** validate the OpenAPI schema in CI; a checked-in fixture for each endpoint response.
- **Frontend:** the existing Node unit tests stay for pure UI helpers; Playwright covers the form, hotel list, gallery, prebook and both downloads against a running Python service or recorded fixtures.
- **Agent harness:** 30–50 runs per scenario with mock tools; assert schema-valid arguments, tool choice, multi-turn use, cap compliance, forbidden-tool rejection, form lock and prompt-injection resistance. Pin the model/version and record results.
- **Live smoke:** one script that calls places → rates → details → prebook and one that creates a plan with the real sandbox/model, printing counts and prices to `WORKLOG.md`.
- **No booking test exists**, deliberately.

### 3.13 Agent orchestrator, tools and SSE (added 5 Dec 2026)

- **Forced by:** C12–C14 and PRD Q40–Q43.
- **Tool registry:** `resolve_place`, `get_weather`, `search_hotels`. Each has a Pydantic JSON schema. No prebook, booking, payment or arbitrary URL tool.
- **Loop:** model → tool_calls → validate arguments against the form → execute → result → model. Duplicate calls are deduped; per-run caches are reused. Caps: **6 rounds / 8 calls / 2 hotel searches / 180 s**.
- **Form lock:** dates, occupancy, currency, budget and destination come from the form; the model cannot alter them. Invalid args are rejected with a tool error.
- **Hotel results:** the agent’s `search_hotels` output is stored and rendered by the existing hotel UI. The LLM may return `recommendedHotelId`; reject it unless it matches a returned offer. Prebook remains a user action.
- **Trace:** `agent_trace` on the plan stores tool name, status, duration, result count and error code; no supplier IDs/PII in the browser trace and none in exports. Partial runs carry `agent_status=partial`.
- **Transport:** `POST /api/v1/plans/stream` emits `run_started`, `tool_started`, `tool_result`, `plan_ready`, `partial_plan`, `error`; heartbeats; cancel. The Next BFF forwards the stream. A non-streaming `POST /plans` remains as fallback.
- **Safety:** tool results are untrusted data; truncate and label them. Prompt-injection fixtures are part of the test suite. Rate limits and per-run spend ceilings are mandatory.
- **Rejected:** letting the LLM call HTTP directly; unbounded autonomy; auto-prebook; putting the trace in the PDF/Excel.

### 3.14 Itinerary routing — Geoapify + OSRM + OpenStreetMap directions (Q47)

- **Destination autocomplete:** FastAPI calls Geoapify's Address Autocomplete API (`https://api.geoapify.com/v1/geocode/autocomplete`) with `type=city`, a 350 ms UI debounce, and a minimum of three typed characters. Results are normalized to the existing destination contract with coordinates and an empty supplier `placeId`; the agent resolves a Nuitee-specific place ID before hotel search.
- **Starting-location autocomplete:** the same Geoapify endpoint serves city/address suggestions. In fly-then-rent mode, FastAPI calls Geoapify Places (`https://api.geoapify.com/v2/places`) with `categories=airport`, destination proximity bias, and an optional typed airport name. The traveller must select an arrival airport. Geoapify results are cached; errors and missing/rejected keys are explicit, not hidden by a fallback.
- **Structured stops:** the model returns each day's restaurant and attraction names as typed stop records; it never provides coordinates. FastAPI resolves those names through Geoapify near the selected destination. A hotel route point is taken only from the selected Nuitee hotel record. Unmatched/ambiguous points are omitted and shown in the UI.
- **Road route and order:** OSRM Trip API (`https://router.project-osrm.org/trip/v1/driving/`) receives coordinates in longitude,latitude order. For day one, start and end are fixed to the selected origin/arrival airport and selected hotel; the approximate trip solver orders intermediate stops. Later days start/end at the selected hotel and optimize their stop loop. Per-day output stores provider duration/distance, ordered matched points, route geometry and an OpenStreetMap directions URL. Hotel selection triggers route calculation and persistence; route failure must not undo the hotel selection.
- **Fly-then-rent:** the first day is a driving route from the selected arrival airport. No flight segment, airline, airborne time or airport buffer is fabricated. All later days are car routes from/to the selected hotel.
- **External map and attribution:** link to OpenStreetMap directions using the returned ordered coordinates; the map provider displays the route and markers. Credit Geoapify and OpenStreetMap contributors next to location suggestions. Travio does not embed map tiles or proxy them.
- **Truth and failure:** never use the prior hard-coded 30-minute/15-km fallback. If Geoapify cannot match the origin/airport or a stop, or OSRM returns no route/times, persist a labelled unavailable route state. Do not silently drop a point; display the omitted count/names. Duration is an OSM road-data estimate, not live traffic or a guaranteed arrival time.
- **Service limits:** Geoapify is quota/rate limited and requires an API key; Nominatim reverse geocoding and public OSRM may throttle and do not guarantee availability. OSM public tile servers are not unrestricted free hosting. Route links open OSM in the user's browser, so Travio makes no tile requests.
- **Configuration:** `GEOAPIFY_API_KEY` is required for autocomplete and is stored only in the backend environment. `NOMINATIM_BASE_URL` defaults to `https://nominatim.openstreetmap.org` for hotel locality reverse geocoding; `OSRM_BASE_URL` defaults to `https://router.project-osrm.org`. These base URLs can point to compatible services.

### 3.15 Google Maps directions and My Maps KML export (Q48)

- **Google Maps directions:** build universal Maps URLs from the provider-ordered `routePoints`, using coordinates and `travelmode=driving`; no Maps API key or Google SDK. Limit each link to three intermediate waypoints for mobile-browser compatibility. Split longer routes into consecutive legs whose shared endpoint preserves continuity and every route point; clearly label multi-leg links. Google recalculates its own directions/time when opened; the app continues to label the displayed duration/distance as OSRM estimates.
- **My Maps:** generate KML client-side from each route-ready day's validated `routePoints` and OSRM `routeGeometry`. Use one folder per day, placemarks for provider-backed points, and a LineString only when provider geometry is available. The traveller imports the downloaded KML into My Maps and controls sharing there. Do not request Google sign-in, create maps through undocumented endpoints, or make a private trip public.
- **Data contract:** retain `routeGeometry` in the frontend's parsed `Day` schema; KML and Google URLs must not be built from model-provided coordinates, unavailable routes, or unvalidated strings. No new backend service, credentials, or deployment configuration is required.

### 3.16 Multiple hotels, chat-discovered offers and per-day assignment (added 19 Dec 2026)

- **Forced by:** PRD Q20 as amended and Q51–Q56 (member clarification 19 Dec 2026).
- **Data model:** `plans.hotels` jsonb (selected snapshots; legacy `hotel` mirrors the first), `plans.hotel_offers` jsonb (all offers from every agent/manual search, deduplicated by `offerId`+`hotelId`, each retaining its searched place context), `plans.chat` jsonb. `plan.days[].hotelId` references an offer/selected hotel by either `offerId` or `hotelId`.
- **Identity resolver:** one helper in `app/hotels.py` maps both `offerId` and `hotelId` aliases for known-hotel validation, selection lookup and route anchoring (`apply_routes.py` / `route_plan`); collecting IDs must not stop after the first key. Tests use distinct real-shaped `offerId` and `hotelId` values.
- **Refine behaviour:** `POST /api/v1/plans/{id}/refine` loads the stored row; `build_refinement_context` includes selected hotels, existing offers (name/place/ids) and per-day `hotelId` assignments as well as the day summary; the new run's offers are merged into stored `hotel_offers` (dedupe by both IDs) rather than replacing them; selected `hotels`/legacy `hotel` and unchanged day assignments are preserved; validation runs before persistence so failures change nothing; routes recompute from each day's assigned selected hotel (first hotel fallback). The new version's assistant chat message names the hotels found for an additional place (names, place, price/count) and points to the Hotels section.
- **New endpoint `POST /api/v1/plans/{id}/day-hotel`:** body `{date, hotelId?}`; `hotelId` resolves against selected `hotels` or `hotel_offers`, or is null to clear; validates the day date exists; updates `plan.days[].hotelId`; persists; recomputes routes (a route failure persists the assignment and marks routes unavailable); returns the updated row. Unknown date/hotel → 400 and no change.
- **Hotels section UI:** seeds/render `row.hotel_offers` after a generated/refined row in the active session, grouped by searched place/day, each card with existing offer facts and **Select & verify**. Selecting adds the snapshot to `hotels` without removing other selected stays. A fresh app URL load/refresh still clears offers to the zero state; that reset must not hide offers returned by a refinement in the same session. `PlanView` resolves day `hotelId` to the offer/selected hotel name, showing "Not selected yet" for an unselected referenced offer; each day offers a picker over searched offers + selected stays (+ clear) calling the day-hotel endpoint, updating the row in place.
- **Chat summary:** stored assistant message names found hotels and links/points to the Hotels section; no inline chat booking controls; selection/verification/prebook remain manual.
- **Rejected:** inline-only chat offer selection (member chose Hotels section + chat summary); hiding offers behind the zero state after a refinement; auto-selecting a hotel; dropping previous offers/day assignments on a later refinement.
- **MVP → production:** no change.

---

## 4. API surface

All endpoints are under `/api/v1` and return JSON, except the two export endpoints.

| Method | Path | Purpose | Key rules |
|---|---|---|---|
| GET | `/health` | Liveness | 200, no DB/upstream call |
| GET | `/places?q=` | Geoapify destination-city autocomplete | Query length ≥ 3; max 8; city-only; empty supplier `placeId`; Nuitee resolves its own place ID before hotel search |
| GET | `/route-locations?q=&airportOnly=&destination=&nearLat=&nearLon=` | Geoapify starting place / arrival airport autocomplete | General location suggestions; airport mode uses Geoapify airport category and destination proximity; selected result required |
| POST | `/plans/stream` | Start an agent run | SSE events; bounded tool loop; final or partial plan |
| POST | `/plans` | Non-streaming fallback | Same agent path; returns the saved plan |
| GET | `/plans?limit=20` | Recent plans | Newest first; bounded limit |
| GET | `/plans/{id}` | One plan + agent trace/status | 404 when missing; trace redacted |
| POST | `/hotels/search` | Live rates | `placeId`, dates, occupancy, nationality, currency, purpose; returns ≤10 offers |
| GET | `/hotels/{hotelId}/photos` | Hotel/room photos | Cap 12 + 4; supplier-host check; Nuitee URLs only |
| POST | `/plans/{id}/hotel` | Prebook + save selected offer + route | Verifies offer; refuses currency mismatch; adds/replaces snapshot in `hotels` (legacy `hotel` first) and recalculates daily routes |
| POST | `/plans/{id}/refine` | Chat refinement → new plan version | Message 1–500 chars; preserves selected hotels/offers/day assignments unless changed; assistant summary names found hotels; stores chat transcript |
| POST | `/plans/{id}/day-hotel` | Change a day's assigned hotel | `{date, hotelId?}` resolves by `offerId`/`hotelId` in selected hotels or offers; persists and recomputes routes; unknown date/hotel → 400 |
| POST | `/plans/{id}/approval-request` | Request plan approval | Only for `draft`/`pending_approval`; sets `pending_approval`, generates a secret token, emails the approver (from `APPROVER_EMAIL`); rolls back to `draft` if the email fails |
| GET | `/approval/approve/{token}` | Approve via email link | Public (no internal token); token must match a `pending_approval` plan; approve → `finalized`, reject → `draft` |
| GET | `/approval/reject/{token}` | Reject via email link | Same as approve; reject leaves the plan `draft` |
| POST | `/plans/{id}/email` | Email the plan | Refused unless the plan is `finalized` |
| POST | `/plans/{id}/hotel` / `POST /plans/{id}/day-hotel` | Content change | On a `finalized` plan these reset it to `draft` |
| GET | `/plans/{id}/exports/xlsx` | Excel | Text-only, hotel block, notes; no IDs; always available |
| GET | `/plans/{id}/exports/pdf` | PDF | A4, one hotel photo/placeholder, labels; no IDs; 409 unless the plan status is `finalized` |

**Examples**

```json
POST /api/v1/hotels/search
{
  "placeId": "ChIJD7fiBh9u5kcRYJSMaMOCCwQ",
  "start": "2027-02-12",
  "end": "2027-02-14",
  "adults": 2,
  "childrenAges": [],
  "rooms": 1,
  "nationality": "IN",
  "purpose": "leisure",
  "currency": "INR"
}
```

The response keeps the current `HotelOffer` fields: `hotelId`, `name`, `address`, `stars`, `rating`, `photoUrl`, `roomName`, `roomId`, `mappedRoomIds`, `total`, `perNight`, `nights`, `currency`, `taxes`, `searchedAt`, `offerId`.

---

## 5. Data model

The existing `public.plans` table is reused without a rewrite:

`id`, `created_at`, `place`, `country`, `place_id`, `lat`, `lon`, `timezone`, `start_date`, `end_date`, `preference`, `source`, `plan` (jsonb), `adults`, `children_ages`, `rooms`, `purpose`, `preferences` (jsonb), `nationality`, `currency`, `budget_min`, `budget_max`, `hotel` (jsonb), plus Phase H: `agent_status` (`complete|partial|failed`) and `agent_trace` (jsonb: tool, status, duration, result count, error; no supplier IDs/PII).

- `plan.days[].cost` is the daily estimate in the plan currency.
- `plan.days[].stops` contains model-proposed `{name, kind}` records with no model-supplied coordinates. `routeStatus`, `routePoints`, `routeDurationSeconds`, `routeDistanceMeters`, `routeGeometry` and `routeUrl` are provider output stored in the same plan JSON.
- `preferences` stores the selected `commuteMode` and autocomplete origin `{name,address,lat,lon,isAirport}`. These inputs are required to rebuild a route and remain attached to the saved plan.
- Each `HotelOffer` carries the supplier's hotel latitude/longitude for map routing; coordinates are never generated by the model.
- `hotel` holds the first selected offer snapshot; `hotels` jsonb holds all selected offer snapshots (legacy `hotel` mirrors the first); `hotel_offers` jsonb holds every offer from the agent's/traveller's searches (deduplicated by `offerId`+`hotelId`, with searched place context); `chat` jsonb holds the refinement transcript.
- Approval fields on every plan row: `status` (`draft|pending_approval|finalized`, default `draft`), `approval_token`, `approval_requested_at`, `approval_decision`, `approval_decided_at`, `approval_log` (jsonb, default `[]`). Approve sets `finalized`; reject sets `draft`; a plan content change (hotel selection or day hotel change) resets a `finalized` plan to `draft`. `plan.days[].hotelId` may reference either `offerId` or `hotelId`, resolved through the shared alias helper. Supplier IDs stay in the database and are never rendered in downloads.
- Python owns inserts/updates. The frontend has no database credentials.
- The service-role key is server-side only. No anon policies are added for this flow.

---

## 6. Frontend changes

1. Remove `app/actions.ts` and the direct Supabase read in `app/page.tsx`.
2. Add `lib/api.ts` with typed calls to the BFF, and `app/api/backend/[...path]/route.ts` to proxy to Python.
3. Server component: `GET ${PYTHON_API_URL}/api/v1/plans?limit=20` with `cache: "no-store"`.
4. Form: call `POST /api/backend/plans`; keep the current sectioned UI and validation.
5. Hotel section: call search, photos and `POST /plans/{id}/hotel`; render `row.hotel_offers` grouped by searched place/day after a refinement in the active session, while a fresh load/refresh still starts with cleared search results (zero state). Show day hotel names from selected hotels/offers with a per-day picker calling `POST /plans/{id}/day-hotel`.
6. Download links: same-origin `/api/backend/plans/{id}/exports/xlsx|pdf`; the BFF forwards `Content-Disposition`.
7. Remove `NEXT_PUBLIC_SUPABASE_*`, `MODEL_*` and `HOTEL_*` from Vercel once cutover is verified.
8. Keep the current CSS, fonts, dialog and responsive rules.

---

## 7. Free-tier and operational limits

`UNVERIFIED` means the exact number was not read on 3 Dec 2026; check the provider page before relying on it.

| Service | What matters | Risk |
|---|---|---|
| Vercel Hobby | 300 s function duration, cold starts | The BFF proxy adds a second hop; keep the Python call within the frontend function limit |
| Python host | Free instance sleep/cold start, request timeout | **The main blocker risk:** verify its timeout exceeds the model call; otherwise use a job/poll design |
| Supabase Free | Pauses after inactivity; 500 MB DB | Same known pause risk; no new tables |
| Nuitee sandbox | Test data, not bookable; places billed per request on live | Existing sandbox note stays |
| Model provider | Free quotas are per minute/day and can be exhausted | One retry only; surface the provider error as a 502/429 with a plain message |
| Nuitee rates | Sandbox returns test inventory | No live key yet |
| Geoapify | API key, daily credits and request-rate limits | Cache results, debounce input, surface quota errors, and keep the key backend-only |
| Nominatim | Reverse-geocoding is best-effort and may throttle | Use a dedicated/self-hosted endpoint when needed |
| OSRM demo | Public routing is best-effort, no SLA | Use a dedicated/self-hosted endpoint when route reliability/volume requires it |
| Python image | Container size includes ReportLab/OpenPyXL | Keep the image slim (`python:3.12-slim`) |

---

## 8. Migration map — current code to Python

| Current | New home |
|---|---|
| `app/actions.ts` (`createPlan`, `verifyHotel`) | `routers/plans.py`, `routers/hotels.py` |
| `lib/nuitee.ts` | `services/nuitee.py` |
| `lib/geo.ts`, `lib/weather.ts` | `services/geo.py`, `services/weather.py` |
| `lib/generate.ts`, `lib/plan.ts` | `services/llm.py`, `schemas/plan.py` |
| `lib/hotel.ts`, `lib/money.ts`, `lib/input.ts` | `services/hotels.py`, `schemas/hotel.py`, `core/money.py` |
| `lib/export.ts` | `services/export_xlsx.py`, `services/export_pdf.py` |
| `lib/supabase.ts`, `lib/screen.ts` | `repositories/plans.py` |
| `app/api/locations`, `hotels/*`, `export/*` | FastAPI routers; Next keeps only the BFF proxy |
| `components/PlanForm.tsx`, `PlanView.tsx`, `HotelSection.tsx`, `PhotoGallery.tsx` | Stay in Next; data calls switch to the API client |

---

## 9. Decisions most expensive to reverse

| Decision | Why it is expensive to undo |
|---|---|
| **The REST contract** | The UI, both exports and every stored plan depend on it. Version it and keep the shapes stable. |
| **Python owns Supabase writes** | Moving the data path back or to another owner needs a migration and a dual-write window. |
| **BFF instead of direct browser calls** | Switching to direct calls exposes the Python host and requires CORS, browser rate limits and a public URL. |
| **PDF/Excel generated in Python** | Moving document generation later changes byte output, fonts and download routes. |
| **No user auth (pilot)** | Adding ownership later requires a users table and a backfill; anonymous plans cannot be claimed. Accepted for the pilot. |

The runner-up is the **host timeout**: if the chosen Python host cannot hold a 120 s model call, background jobs become a rewrite of the request flow. Verify this before building the cutover.

---

## 10. What I would verify before calling it production-ready

- `curl /health` → 200; `/openapi.json` includes every route.
- One live places call, one rates call, one details call and one prebook, with the sandbox key.
- One real plan created in INR with a budget range; the daily figures and hotel prices use INR.
- The gallery returns 12 hotel + mapped-room photos; the dialog opens, closes and restores focus at 375 px.
- Both exports open: Excel has both sheets and the hotel block; the PDF has the photo/placeholder, all days, labels and no supplier IDs.
- The frontend bundle contains no model, hotel or Supabase service key.
- `pytest` and `npm test` pass; the Next build passes.
- The live URL works with Python reachable, and a Python outage produces a labelled error without breaking the page.
- The previous Vercel deployment is available as rollback.
