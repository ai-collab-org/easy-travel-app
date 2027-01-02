# TECH-STACK — Easy Travel AI Agent App

**Status:** DRAFT, v11 · Written 26 November 2026 · Updated 13 December 2026 · Inputs: `PRD.md` (Rev 19) and **100 users**.

> **Architecture superseded:** the split Next.js + FastAPI design and current routing amendment are documented in [`TECH-STACK-WITH-PYTHON.md`](./TECH-STACK-WITH-PYTHON.md). Use that file for implementation; this document preserves earlier design history.

This document answers one question: **what do we build it with, and why that?** Every choice below is paired with the PRD constraint that forced it. Where a choice is only a preference, it is labelled as one and it is not in the stack.

> **Amendment, 26 Nov 2026 (after the build instruction).** Plans are now stored in Supabase and read with the publishable browser key. This supersedes §3.5's service-role-only access and §3.6/§3.7's "nothing stored". One table, `plans`; RLS on; anon select/insert/update/delete; grants in the same migration. There is still no auth, so anyone with the project URL and that publishable key can read, insert, update and delete every saved plan. The model key, if added later, stays server-side. With no model key configured, the app falls back to a clearly labelled built-in sample — the model path is implemented but has not been run.

> **Amendment, 15 Dec 2026 (agentic refinement loop).** PRD Q49–Q50 add a chatbot-style refinement loop in the plan result panel: natural-language input refines or changes the plan as a new version (new plan row; the previous version stays saved), re-runs the same research loop, recomputes day routes from the selected hotel's coordinates, and stores the chat transcript with the plan in a new additive `chat` column. Design: new `POST /api/v1/plans/{plan_id}/refine` route and `§3.21`.

> **Amendment, 1 Dec 2026 (real-time hotels).** Nuitee Connect (LiteAPI v3.0) is added as a second live integration for hotel content, rates, availability and prebook verification. This supersedes C3's "one live lookup", §3.5's table set (a hotel-search cache is added), §3.10's destination search (Nuitee `/data/places` becomes the source of the `placeId`), §3.12's input/output schemas, §3.15's secret list, and §7.2's "hotel names will be invented". The hotel is one per trip, selected by the traveller; the model no longer generates hotels or hotel prices. Booking and payment remain out (PRD Q22). §3.19 is the new integration section. Every endpoint below was exercised against the supplied sandbox key on 1 Dec 2026 (§9).

> **Amendment, 19 Dec 2026 (multiple hotels / split stays).** A plan can store several selected hotels: the plans table gains a `hotels` jsonb column (default `[]`), kept in sync with the legacy `hotel` column (first hotel). Each itinerary day may carry an optional `hotelId` (the offerId or hotelId of a hotel from the search results; it becomes binding when that hotel is selected); `app/hotels.py` validates that every referenced hotel exists in the selected hotels or the search results. `POST /api/v1/plans/{id}/hotel` now adds further hotels to the list instead of overwriting, and the response includes `hotels` alongside `hotel`. The agent `search_hotels` tool accepts an optional `place` argument to search hotels for an additional place (e.g. Sliguri), and the agent/system prompts allow per-day `hotelId` in the plan JSON. Exports list every selected hotel. PRD Q20 as amended (Q51–Q53).

> **Amendment, 19 Dec 2026 (multi-hotel chat selection clarified).** PRD Q54–Q56 require the Hotels section to render the offers stored in `plan.hotel_offers` (grouped by searched place/day) after a chat refinement in the active session, with **Select & verify** on every offer; the load/refresh zero state still clears search results but must not hide offers from that session's refinement. The chat assistant reply names the hotels found for an additional place and points to the Hotels section. Day rows resolve `day.hotelId` against both `offerId` and `hotelId`, show the offer name or "not selected yet", and offer a per-day picker; changing a day's hotel calls a new `POST /api/v1/plans/{id}/day-hotel` endpoint that persists the day assignment and recomputes routes. Refinement context and persistence must preserve selected hotels, existing offers (merged/deduplicated) and unchanged day assignments. Design: §3.23.
> **Amendment, 13 Dec 2026 (Stripe Checkout, manual capture).** Payment moves from a card form posted to the backend to **Stripe Checkout** (hosted, card-only in test mode). New backend module `app/payments.py`: create a `checkout.Session` (`capture_method=manual`), verify server-side that the PaymentIntent for the session is `requires_capture` with the exact amount and currency, capture only after the supplier returns a confirmed booking, and cancel the authorization when the supplier refuses. New routes: `POST /api/v1/plans/{id}/checkout` and `POST /api/v1/plans/{id}/checkout/complete`. Card details never hit our servers; PCI scope stays with Stripe. Env: `STRIPE_SECRET_KEY` and `APP_BASE_URL` on the backend. The publishable key is not needed for hosted Checkout. Webhooks are the required production hardening and are not wired yet; completion currently relies on the Stripe-verified return call.

> **Amendment, 2 Dec 2026 (daily currency and nightly budget range).** The daily estimate is now generated in the plan's chosen currency, not converted from USD (PRD Q36). The hotel list gains an optional min/max nightly budget over all rooms, saved on the plan, with an in-range filter, a view-only "Show all offers" and one deterministic "Best value in your range" badge (PRD Q37). This supersedes C4's USD daily figure, §3.12's `costUSD`/USD schema and §3.19's ranking-only list. The code change was implemented on 2 Dec: `cost` in the plan currency, `budget_min`/`budget_max`, in-range filtering and the deterministic badge.

> **Amendment, 1 Dec 2026 (currency and download states).** Hotel prices are requested from Nuitee in one of **INR, USD, CAD, AUD, EUR**, chosen on the form and stored on the plan (PRD Q34). No conversion is done; a price returned in another currency is refused. Display uses a currency formatter on screen and ISO codes in generated files (the PDF font cannot render ₹). Both download buttons are neutral until clicked (Q35); the component state is client-only. §3.19, §3.12 and §9 are updated; the currency column is in §3.5.

> **Amendment, 1 Dec 2026 (photos and dual download).** Two additive capabilities: (1) a photo gallery per hotel and per selected room, with an in-page viewer; (2) the plan downloads as either Excel or PDF. PDF is generated server-side with **`pdf-lib`**, a pure-JS library, in the same route pattern as the Excel export; no headless browser is involved. Photos are displayed from Nuitee's public URLs and are never rehosted; the PDF embeds exactly one hotel image, fetched server-side, with a labelled placeholder on failure. §3.11 becomes "documents", §3.20 is the new gallery section, and §9 records the photo-detail test. PRD Q27–Q33.

> **Amendment, 6 Dec 2026 (standalone Google SSO).** PRD Q58 adds an optional Google OAuth PKCE flow through Supabase Auth at `/login`, with a fixed `/auth/callback`, session display and sign-out. The planner and plan APIs remain public under their existing access model; the new session does not imply per-user plan ownership or authorization. The Google client secret stays in Supabase's provider settings, while only the existing public Supabase URL and publishable key are used by the browser.

> **Amendment, 6 Dec 2026 (email/password authentication).** PRD Q59 adds email/password sign-in on `/login` and registration on `/register`, using Supabase Auth's browser SDK. Supabase Auth owns password hashing and account records; Travio never creates a password table or stores raw/reversibly encrypted passwords. Email-confirmation flow returns through the existing fixed callback; the planner and anonymous plan policies remain unchanged.

> **Amendment, 13 Dec 2026 (post-login planner account control).** PRD Q60 changes successful Google and email sign-in navigation to `/`. A client-side header control reads the current Supabase session, displays an account icon and provider-supplied profile name when available (account email fallback), and offers sign-out; when signed out it shows the sign-in link. Sign-out clears the session and restores the signed-out state. No plan ownership or API authorization is added.

> **Amendment, 13 Dec 2026 (registration profile details).** PRD Q61 extends `/register` with required first/last name and optional middle name, gender (Male/Female/Other), date of birth and address. The browser validates the fields and submits them as Supabase Auth user metadata; `full_name` is composed for the existing header label. At that step, no profile table or extra fields were added; Q62 below subsequently adds the profile table. Plan ownership is unchanged.

> **Amendment, 13 Dec 2026 (private profiles for both Auth methods).** PRD Q62 adds `public.profiles`, linked to `auth.users`. A restricted `auth.users` insert trigger creates a profile for Google or email accounts from available Auth metadata; the migration backfills existing users. RLS allows authenticated users to read only their own row; anonymous access and plan policies are unchanged. The migration is present locally but has not been applied to the existing Supabase project.

> **The weather collision is resolved by the revised Q7.** The free weather source forecasts **16 days**; the PRD allows trips starting up to **two years** out. Under the revised Q7 the app no longer refuses those trips: it generates the plan and marks the days without live weather as unavailable. §7.1 describes the behaviour and the three rules that keep the gap honest. **No paid weather plan is needed for the PRD as written.**

**Verified or not.** Every vendor limit quoted here was read from the vendor's own page on 26 Nov 2026 and the page is named in §9. Anything I could not verify is marked `UNVERIFIED`.

---

## 0. The scale, in one line

100 users, roughly 3 plans each, is **~300 generations a month** — a few thousand weather calls, **a few hundred hotel searches and prebooks** (each search is one rates call plus content merges), and a few hundred file downloads. Every hard limit on the free tiers is one to three orders of magnitude away from that number. **Nothing about 100 users forces a paid plan.** What forces a paid plan is a licence term, a retention limit, or a feature the free tier does not cover — and §5 names each one.

The stack that follows is therefore chosen for the cheapest thing that works, not for headroom.

---

## 1. The constraints that decide the stack

| # | Constraint (from the PRD) | What it rules out |
|---|---|---|
| C1 | **100 users**, not "web scale" | Queues, Redis, read replicas, a worker fleet, Kubernetes, CDN tuning, multi-region |
| C2 | **Planner needs no login; optional standalone Google or email/password Auth. Plans stored anonymously** (Q1, Q4, Q58–Q60) | Required authentication, user-owned plans, file storage; the plans list remains anonymous |
| C3 | **Two live integrations: weather and hotels** (Q2 as amended) | A third live source (flights, routing, events); an aggregation layer beyond these two |
| C4 | **Structured plan**: per day, meals, travel time, one non-hotel figure in the plan currency, prose; one selected hotel per trip (Q5, Q8b, Q20, Q36) | A free-text prompt with no schema — the output must be machine-checked |
| C5 | **≤ 1 month, one destination** (Q5, Q6, Q9) | Streaming, background jobs, chunked generation |
| C6 | **Download as an Excel file** (Q4) | Object storage — the file is built in memory and returned |
| C7 | **One Supabase project only** (your brief) | A dev project, a staging project, branching |
| C8 | **Free tier until proven otherwise** | Anything whose free tier is a 14-day trial |
| C9 | **Hotel facts must be live** (Q20, Q21, Q22) | Model-generated hotel names, prices, availability or ratings; cached prices shown as current |
| C10 | **No booking, payment or guest data** (Q22) — superseded 10 Dec 2026 by **Q44**: booking and payment via our own gateway (Stripe) and the hotel API's `/rates/book`; guest data is collected only for the booking form (the traveller's details, used for the holder and for every room's guest entry). | Payment SDKs without the hotel API's book API, card data in our own store beyond the booking form, storing personal data beyond the booking records |

---

## 2. The architecture, in one picture

```mermaid
flowchart LR
  B[Browser<br/>planner + optional login] -->|GET /api/locations?q=| N[Next.js on Vercel]
  B -->|Google OAuth PKCE| AU[Supabase Auth]
  B -->|POST itinerary server action| N
  B -->|POST /api/hotels/search| N
  B -->|GET /api/hotels/photos| N
  B -->|POST verifyHotel server action| N
  B -->|GET /api/export/:id?format=xlsx| N
  B -->|GET /api/export/:id?format=pdf| N
  N -->|cache + rate limit| S[(Supabase<br/>Postgres)]
  N -->|places + rates + details + prebook| H[Nuitee Connect]
  H -->|public photo URLs| B
  N -->|geocode + weather| W[Open-Meteo]
  N -->|one structured call| M[Model provider]
  N -->|.xlsx / .pdf bytes| B
```

Routes, all server-side, no key in the browser:

1. `GET /api/locations?q=` — type-ahead. Calls Nuitee `/data/places?textQuery=` (and `type=locality` where it succeeds), caches the results, returns up to 8 places with `placeId`, display name and address. On selection the server geocodes name + address with Open-Meteo to get coordinates and timezone for weather (A26).
2. **Itinerary action** (server action, currently `createPlan`) — validates the form, fetches weather for the days inside the forecast window, builds the prompt from the structured preferences, calls the model once, validates the JSON against a schema, runs the label check, saves the plan. Days outside the window come back as `null` and are labelled (Q7). **No hotel is requested from the model.**
3. `POST /api/hotels/search` — takes `placeId`, check-in/check-out, occupancy array (from the displayed summary), nationality and purpose; calls Nuitee `/hotels/rates` (`placeId`, `maxRatesPerHotel=1`, `roomMapping=true`, `limit≈20`), then merges content from `/data/hotels?hotelIds=…` because the sandbox rates response carries no name/photo/rating; ranks and returns up to 10 offers.
4. `GET /api/hotels/photos?hotelId=…` — calls Nuitee `/data/hotel?hotelId=…` once per gallery, returns up to 12 `hotelImages` and room photo sets keyed by room ID, so the UI can attach up to 4 photos to the selected offer's `mappedRoomId`. Cached 5 minutes. No image bytes pass through this route; it returns Nuitee URLs only.
5. **`verifyHotel` server action** — takes a plan id and one offer, calls Nuitee `/rates/prebook`, stores the verified snapshot on the plan, and returns the confirmed price. It never calls `/rates/book`; no guest data is collected (C10).
6. `GET /api/export/:id?format=xlsx` — loads the saved plan, validates it, and returns a text-only `.xlsx` file. No model call, no hotel call.
7. `GET /api/export/:id?format=pdf` — loads the same plan, fetches the selected hotel's main photo once, lays out an A4 portrait document with `pdf-lib`, and returns `.pdf` bytes. A failed image fetch produces a labelled
8. After an export, the app offers "Send to my email"; the backend asks for the email, then sends the same file bytes to that address via the Composio Gmail connector. placeholder, never a failed download.
9. **Refine a plan** — `POST /api/v1/plans/{plan_id}/refine` (internal token). Body: `{plan_id, message, overrides?}`. The message must be non-empty and at most 500 characters; `overrides` are the plan inputs the user also changed (start, end, pace, interests, currency; the destination stays locked). The server loads the plan row, merges the overrides with the stored inputs and validates with the existing input contract, runs the existing agent loop with the message as the refinement instruction, validates the returned plan (Plan schema + label check), re-runs the route pass if a hotel is selected, and saves the refined plan as a **new version** (new plan id). The chat transcript is stored with the new row in a new additive `chat` column. An unparseable or unknown request returns a clear message and changes nothing.

Why these boundaries: the type-ahead fires on every keystroke and must be cheap; the itinerary is the slow, expensive call; hotel search is a separate, retryable, user-initiated action whose failure must not destroy the plan; the photo route returns links rather than proxying megabytes through Vercel; prebook is a one-off confirmation per selected offer; both exports must be deterministic and must not re-generate (Q13).

---

## 3. Layer by layer

Each entry is: **choice → the constraint that forced it → what I rejected and why → MVP vs production.**

### 3.1 Frontend framework — Next.js (App Router) + TypeScript

- **Forced by:** C2 (the model key must never reach the browser, so the screen and its three server endpoints should be one deployable), C6 (file generation happens on the server), C8 (Vercel's free tier is built for this).
- **Rejected:**
  - **Vite + React SPA** — would need a separate backend for the key and the file; two deploys for one screen.
  - **Remix / SvelteKit** — same category, same fit; rejected only because the starter repo is already Next.js and there is no reason to pay a migration for no gain.
  - **Plain server-rendered HTML** — no typed boundary to the model output, and the type-ahead needs client interactivity.
  - **A native or desktop app** — the PRD's audience opens a link.
- **TypeScript** is not a preference here: the model's output is untrusted data that must be parsed into a known shape (C4). A typed schema at that boundary is the whole safety mechanism.
- **MVP → production:** no change.

### 3.2 Styling — Tailwind CSS, no component kit

- **Forced by:** one screen, mobile-first, and the brand rules in the operating instructions (two fonts, one radius, 44 px targets, 375 px first). A kit would fight those.
- **Rejected:**
  - **A component library (MUI, Chakra, shadcn as a dependency)** — generic look, extra bundle, and the screen is a form plus a list; there is nothing to buy.
  - **CSS-in-JS runtime** — a runtime cost for a single page.
- **MVP → production:** no change.

### 3.3 Hosting — Vercel, Hobby plan

- **Forced by:** C8 (free), C2 (server endpoints in the same project), and the fact that Hobby's function limit is **300 s** (verified, §9) — far above the ~20–60 s a one-month plan will take.
- **Rejected:**
  - **Cloudflare Pages / Workers** — free and fast, but the Node libraries this app needs (`exceljs`, the model SDK) run more reliably on a Node runtime than on the Workers runtime. Not worth the friction to save $0.
  - **Netlify** — equivalent; no reason to leave the repo's existing deployment path.
  - **Fly.io / Render / a $5 VPS** — a server to patch, a TLS certificate to renew, a process to keep alive, all to serve 100 users. This is the enterprise instinct in miniature.
  - **Supabase hosting the frontend** — Supabase does not host a Next.js app.
- **Region:** create the Supabase project in one region and pin the Vercel function region to the same one (`vercel.json` → `regions`). At 100 users the only latency a human can feel is a cross-region round trip between the function and the database.
- **MVP → production:** plan upgrade only, no code change (Pro, $20/mo, verified).

### 3.4 Server functions — Next.js route handlers

- **Forced by:** C2 (key isolation), C4 (the model must be called from a server), C6 (bytes built server-side).
- **Rejected:**
  - **Supabase Edge Functions** — a second deploy surface, a second place for secrets, and Deno friction with the spreadsheet library. The free allowance (500 k invocations) is generous, but it buys nothing here.
  - **A separate Node service** — another thing to deploy and monitor.
  - **Calling the model from the browser** — leaks the key. Not an option.
- **Limits set in code:** `export const maxDuration = 300` on the itinerary route; a 5 s timeout on weather, 120 s on the model. A weather failure is **not** an error path — it returns null weather and the plan continues (Q7). Only a model failure or an unparseable plan yields the generic message.
- **MVP → production:** no change.

### 3.5 Database — Supabase Postgres, one project

- **Forced by:** C7 (one project) and D21 (plans are stored so they survive a refresh). Beyond that, only three things need to survive between requests: a place cache, rate-limit counters, and a minimal error log.
- **What is in it — one live application table, one profile migration prepared locally, plus the caches still planned:**
  - `plans` — **live** (16 rows after the 1 Dec build, including member-created plans): id, created_at, place, country, lat, lon, timezone, start_date, end_date, preference, source, plan, place_id, adults, children_ages, rooms, purpose, preferences (jsonb), nationality, **currency** (USD/INR/CAD/AUD/EUR), hotel (jsonb). Phase G added nullable `budget_min` and `budget_max` (per night, all rooms, plan currency) and migrated the plan JSON key `costUSD` to `cost`; both are live. RLS on, four anon policies plus grants (D21). The 1 Dec migration was applied; existing rows took safe defaults and kept their legacy `preference` text. `hotel` stores the chosen offer snapshot including supplier IDs, which are never rendered in the app or the downloads.
  - `profiles` — migration prepared at `supabase/migrations/20261213000000_create_private_profiles.sql`, **not yet applied**. One row per `auth.users.id`, with available name, gender, DOB and address metadata. A `SECURITY DEFINER` insert trigger supports both Google and email account creation; a backfill covers existing users. RLS and authenticated-only `SELECT` grant each user access only to their own row; anonymous users have no grants or policies. No password is copied.
  - `place_cache` (planned) — `placeId`, display name, formatted address, resolved lat/lon/timezone. Makes the type-ahead instant and separates the Nuitee `placeId` from the weather coordinates (A26).
  - `bookings` (added 10 Dec 2026, Q44) — prebookId, bookingId, booking status, the traveller's guest details (holder plus one guest entry per room, the same details), the price and currency, and the booking timestamps. Guest details are collected only for the booking form.
  - `rate_limit` (planned) — hashed IP, window start, count; now also counts hotel searches (see 3.14).
  - `gen_error` (planned) — timestamp, error class, stage (`weather` / `model` / `schema` / `labels` / `hotels` / `prebook`). **No offer ID, no place, no dates, no party, no plan.** A hotel outage is logged as a **warning**, not an error, because it does not stop the itinerary.
- **Access:** the browser reads and writes `plans` with the publishable key (D21). After the profile migration is applied, the browser can read only its signed-in user's `profiles` row under RLS; creation is by the Auth trigger. Everything else — caches, counters, errors — is server-only via the service role, and RLS is on with no policies for those tables. The Nuitee key is **never** in the browser.
- **Rejected:**
  - **No database at all** — already reversed by D21; plans must survive refresh.
  - **Storing live offers** — a stale price is a false price (C9); only the chosen snapshot is stored.
  - **SQLite on a volume** — serverless has no persistent local disk.
  - **Firebase / a document store** — wrong shape for a cache and counters, and a second vendor.
  - **Neon / Turso** — second vendor for no gain.
  - **A second Supabase project for dev** — forbidden by your brief, and it would waste the two-project allowance.
- **Dev vs prod on one project:** `supabase start` runs the stack locally in Docker; the single hosted project is production; migrations are the only bridge. The two-project allowance stays unused.
- **MVP → production:** no schema change beyond the additive 1 Dec migration. A plan upgrade removes the pause (§5).

### 3.6 Authentication — optional standalone Google and email/password

- **Forced by:** Q58–Q62. The planner remains usable without signing in; the login module is an optional identity flow and does not protect plans or API routes.
- **Choice:** Supabase Auth with the existing `@supabase/supabase-js` browser dependency. Google OAuth uses PKCE; email/password uses `signInWithPassword` and `signUp`. The fixed `/auth/callback` exchanges returned PKCE codes for a session; email signup can require a confirmation email and uses that same callback.
- **Post-login navigation and header:** successful Google callback and email sign-in navigate to `/`. A client-side header control subscribes to Supabase Auth state, displays an account icon and the profile name from `user_metadata.full_name` or `user_metadata.name` when available (otherwise the signed-in email), and provides a sign-out button; signed out, it displays the sign-in link. Sign-out clears the local Supabase session and returns the header to the signed-out state. The control is presentation only, not an authorization boundary.
- **Registration profile:** `/register` requires trimmed first and last names; middle name, gender (`Male`, `Female`, `Other`), ISO date of birth and address are optional. Validate the date and reject future DOBs. Submit these values as Supabase Auth user metadata, composing `full_name` from the name fields for header display; omit blank optional values.
- **Profile row for both providers:** the migration trigger copies available `raw_user_meta_data` into `public.profiles` on `auth.users` insert; this covers email signup and Google OAuth users. Existing Auth users are backfilled once. The browser receives authenticated `SELECT` only, with an RLS `auth.uid() = id` policy; there is no anon policy or direct client insert. New email users' required first/last names are enforced in the trigger too. User metadata is input data, never an authorization boundary.
- **Password storage:** Supabase Auth verifies passwords and stores password hashes in its managed auth records. Travio never writes passwords to the `plans` table, a custom user table, logs or URLs; it does not encrypt passwords reversibly.
- **Configuration:** set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the frontend; enable Google/email providers as needed, store only the Google OAuth client ID/secret in Supabase, set the Supabase Site URL and allow the local/deployed `/auth/callback` URLs. The Google client secret is never sent to or stored in the browser.
- **Important boundary:** this session is not an authorization boundary. Existing plan APIs and anonymous database policies are unchanged, and the login page states that saved plans are not user-isolated. Do not describe the app as protected by sign-in.
- **Rejected:** gating the planner, changing plan ownership/RLS, storing passwords in profiles, or exposing profiles to anon; account authentication remains standalone.
- **MVP → production:** no change unless the member later asks to make plans private; that separate change must add owner-aware backend authorization and RLS before claiming per-user access.

### 3.7 File storage — none

- **Forced by:** Q4 (download only). The `.xlsx` is built in memory and streamed back; there is no bucket, no signed URL, no retention policy.
- **Rejected:** any object storage. It would add a vendor, a cleanup job, and a privacy question for a file the user can simply keep.
- **MVP → production:** no change.

### 3.8 Model — one provider behind a one-file adapter, a small model

- **Forced by:** C4 (a single structured call, schema-checked), C5 (≤ 31 days in one response), cost (300 calls a month must be trivial), and the PRD's own scope: **generic suggestions**, not research.
- **Choice:** an OpenAI-compatible chat API, with the model ID pinned in one environment variable. **Configured on 26 Nov as DeepSeek `deepseek-chat` at `https://api.deepseek.com/v1`**, and verified with two real three-to-five-day plans. The endpoint reports the served model as `deepseek-flash`, which is worth knowing when reading logs. Swapping providers or model IDs is still a one-line env change.
- **Rejected:**
  - **A frontier model** — roughly an order of magnitude more expensive for output the PRD explicitly calls generic.
  - **Multiple providers with fallback/routing** — no failure mode at 300 calls a month justifies it; the adapter keeps the door open.
  - **A self-hosted model** — a GPU, a queue and an ops burden for 300 calls.
  - **One call per day of the trip** — 31 calls, 31 chances to disagree with each other, and a coherent plan is one document. One call, whole plan.
- **Hard guarantees in code:** JSON-schema response, temperature low, `max_tokens` sized to the trip, and a **schema validation that rejects a malformed plan rather than repairing it**.
- **No hotels in the prompt's output (1 Dec):** the model receives the destination, dates, weather, purpose, interests and pace, and is told it has no hotel data: it must not name, price, rate or claim availability for any hotel. The output schema has **no hotel field at all**; the chosen hotel is added to the plan by the app from Nuitee (Q20).
- **Structured preference in (Q18):** the prompt receives `{ interests: string[], pace: "relaxed"|"balanced"|"packed", purpose: "leisure"|"work", currency }`, not free text. A 400-character preference field no longer exists.
- **Per-day volume (A19):** the number of items a day carries is copied from the supplied sample itinerary and pinned in the prompt, not left to the model to choose.
- **Daily currency (Q36):** the prompt names the ISO currency and asks for `cost` in it. No FX conversion exists in code. The output is stored as `cost` plus the plan's `currency`; the label renders symbol + ISO on screen and ISO in files.
- **MVP → production:** model swap = one env var. Prompt re-tuning = a re-test, not a rewrite.

### 3.9 Weather — Open-Meteo

- **Forced by:** C3 (live weather alongside live hotels), C8 (free), and the need for daily max/min, a weather code and precipitation probability for arbitrary coordinates.
- **Choice:** Open-Meteo's forecast endpoint (`/v1/forecast`, `forecast_days` up to **16**, verified).
- **Rejected:**
  - **OpenWeatherMap free** — 1,000 calls/day is enough at this scale, but it needs a key, a signup and a card on file later; Open-Meteo needs none for evaluation.
  - **WeatherAPI / Tomorrow.io** — same, plus tighter free tiers.
  - **Scraping** — fragile and against terms.
- **Two terms to respect, from their own pages:** the free tier is **non-commercial** and rate-limited to **600 calls/min, 5,000/hour, 10,000/day, 300,000/month**; commercial use requires a paid plan and an API key; the data is **CC BY 4.0, so attribution is mandatory** (verified, §9). Attribution goes on screen and in the spreadsheet, and it is a build task, not a nicety.
- **Days beyond the window:** request only the days the forecast covers, return the rest as `null`, and let the plan continue with a labelled gap (§7.1). This is why the free 16-day forecast is sufficient for the PRD's two-year date window.
- **MVP → production:** if monetised, a paid plan and `customer-api.open-meteo.com` + key = config. The only reason to buy a weather plan later is wanting **typical conditions** for far-future dates — a feature, not a fix.

### 3.10 Location type-ahead — Nuitee places, with a weather geocode (amended 1 Dec)

- **Forced by:** Q3b (a list with type-ahead, selection only — no free text), Q20 (hotel search needs a Nuitee `placeId`), and the weather call, which needs coordinates and a timezone.
- **Choice:** Nuitee `GET /data/places?textQuery=…&type=locality` behind our own `/api/locations`, cached in `place_cache`. Te user selects a place; the server then resolves coordinates and timezone for weather by geocoding `displayName + formattedAddress` with Open-Meteo (A26). The selected Nuitee `placeId` is what the hotel search uses. Nothing is typed as free text into the plan.
- **Fallback:** if Nuitee places fails, the existing Open-Meteo geocoder still feeds the dropdown; the hotel search then uses `cityName + countryCode` instead of `placeId`, and says so if it also fails.
- **Rejected:**
  - **Open-Meteo geocoding as the primary source** — no `placeId`, so the required hotel flow could not run (the member's Step 1).
  - **A hand-curated destination list** — unnecessary; both sources are searchable.
  - **Google Places / Mapbox** — a card, a key, a bill, for the same dropdown.
  - **Browser geolocation** — a different feature.
- **Guardrails:** minimum 2 characters, 250 ms debounce, max 8 results, locality results only (verified `type=locality` works; `type=CITY` returns 500), the chosen place's coordinates and timezone cached with it.
- **MVP → production:** no change; the Nuitee key swap is config.

### 3.11 Documents — `exceljs` for Excel, `pdf-lib` for PDF (amended 1 Dec)

- **Forced by:** Q4 and the client's word for it ("an Excel file"), Q29–Q32 (the traveller chooses Excel or PDF), and metric 6: **the labels must survive both files**, so both need a notes/labels surface.
- **Excel — `exceljs`:**
  - **Shape:** sheet 1 `Itinerary` — Day, Date, Meals, Travel time, Est. non-hotel spend per person/day USD, Sightseeing, Weather; the trip's hotel appears once at the top with name, address, stars, rating, room summary, stay total, per-night average and verified time. Sheet 2 `Notes` — suggestions are not verified, daily spend excludes the hotel, hotel prices are live Nuitee values, sandbox note when applicable, nothing is booked, weather attribution. **Text only, no embedded photo** (Q31).
  - **Rejected:** CSV (no notes sheet, breaks on commas); SheetJS (npm release lag); embedding the hotel photo (larger file, no reader benefit — Q31).
- **PDF — `pdf-lib`:**
  - **Why this library:** pure JavaScript, no native binaries, no headless Chrome, no filesystem dependency; works in a Vercel Node route, builds bytes in memory, and can embed JPEG/PNG. `pdfkit` was the alternative but its stream/font plumbing is heavier; `@react-pdf/renderer` pulls a React renderer for one document and adds React 19 compatibility risk; a headless-browser print pipeline would not fit Hobby's runtime.
  - **Shape:** A4 portrait (595×842 pt), brand colours on the cover and section headers, the trip summary, the selected hotel block with **one embedded main photo**, then each day's meals, travel time, non-hotel estimate, sightseeing and weather (including the gap sentence). Multi-page with a repeated footer: estimate/live-price labels, "nothing is booked", sandbox note when applicable, photo credit and page number. **No offer ID or booking link** (Q32).
  - **Image rule:** fetch the selected hotel's `main_photo` server-side once, with a 5 s timeout; on failure, draw a labelled "Hotel photo unavailable" box and continue. A PDF never fails because an image failed (Q30). Cap the image's pixel dimensions when embedding so file size stays in the low-MB range.
  - **Typography:** PDF-standard Helvetica by default. A brand font file is only used if supplied and licensed (A32); standard fonts avoid bundling a font in the function.
  - **Rejected:** client-side jsPDF (ships layout and images to the browser, and repeats data handling); serverless headless Chrome (runtime and cold-start cost); HTML-to-PDF services (a third vendor for one file).
- **Shared:** both routes validate the posted plan with the same Zod schema, build the same labelled rows from one shared formatter, and are deterministic — no model or hotel call. The PDF is a snapshot; re-downloading after a new search can differ, and the file carries the verified time (A30).
- **MVP → production:** no change. Font embedding and richer branding are a later, additive step.

### 3.12 Validation at both edges — Zod

- **Forced by:** C4, C9 and the PRD's metrics: 16 bad submissions refused (metric 4), 100 % of costs labelled (metric 8), occupancy fidelity (metric 13), no transaction (metric 15). None can be proven by eye.
- **Three schemas, one source of truth:**
  - **Input v2:** place (`placeId`, name, country, lat, lon, timezone), start, end, adults (1–9), `childrenAges` (0–8 entries, each 0–17), rooms (1–5), purpose (`leisure|work`), interests (subset of the eight), pace (`relaxed|balanced|packed`), nationality (ISO-2), currency (`USD|INR|CAD|AUD|EUR`), optional `budgetMin`/`budgetMax` (per night, all rooms, plan currency). Cross-field rules: total guests 1–9, rooms ≤ adults (every room needs an adult), no child age missing, `0 ≤ min ≤ max` and `max > 0` when supplied. Q9's date bounds stay encoded.
  - **Plan output:** summary and days only. **No `hotel` field.** Each day has meals, travel time, `cost` (positive, per person, **excluding hotel**, in the plan currency — Q25/Q36), sightseeing, nullable weather. Dates must exactly cover the range.
  - **Hotel offer:** `hotelId`, name, address, stars, rating, photo, `offerId` (opaque), total, per-night average, nights, `currency` (the five-value enum), taxes array, `searchedAt`, and optionally `prebookId`/`verifiedAt` after Prebook. An offer with no total in the requested currency is rejected, not converted. A prebook returning a different currency is refused.
  - **Photo response:** an https URL on a public supplier host (Nuitee CDN or hotel-brand host; private/local hosts and HTTP are refused), non-empty alt text (supplier caption or fallback), a room ID when it is a room photo, and hard caps of 12 hotel / 4 room. Anything failing the URL check is dropped, never rendered.
- **The label check:** because Q11 lets the model choose the wording, a deterministic post-check runs after the schema check — it looks for the required label tokens ("estimate", "suggestion", a booking disclaimer, **and "weather information is not available" whenever any day has a null weather value**). If a token is missing, the app **prepends a fixed label written in code** rather than failing the user. The hotel block carries fixed code-written labels: "Live price from Nuitee", the search time, the sandbox note while the sandbox key is in use, and "Price verified" only after Prebook (§7.3).
- **Rejected:** trusting the prompt alone; repairing malformed JSON with regex; a separate validation library (Zod is already the natural fit and shares types with the client).
- **MVP → production:** no change.

### 3.13 Dates and timezone — `date-fns` + `Intl`, server re-checks everything

- **Forced by:** Q9 as confirmed — past dates refused, a single-day range allowed, no more than one calendar month from the start, end no later than 31 December of the year after next (A15, A17, A18) — plus A20 (the traveler's local date decides "today"), DST across a month-long range, and Q26 (hotel checkout is the day after the end date; a single-day trip is one night).
- **Choice:** compute bounds on the client for the picker, **re-validate on the server** (never trust the client), and use the place's IANA timezone from geocoding for weather day boundaries.
- **Rejected:** a database-side date library; storing timestamps instead of the stored `date` columns; `Temporal` — correct, but not worth betting the date rules on its runtime support when `date-fns` is boring and already works.
- **MVP → production:** no change.

### 3.14 Rate limiting and abuse — a Postgres counter, plus provider spend caps

- **Forced by:** C2 (no login means the endpoints are public) and the fact that every request spends model money and every hotel search spends Nuitee money. 100 real users does not mean 100 callers.
- **Choice:** one row per hashed IP per window (hour and day), upserted through a small Postgres function; proposed limits **10 generations/hour, 40/day per IP**, **20 hotel searches/hour, 60/day**, and a **global daily cap** that protects the monthly model and Nuitee budget. A search in flight disables its button; an identical search inside 5 minutes hits the offer cache and costs nothing.
- **Rejected:**
  - **Upstash / Redis** — a fourth vendor to serve 100 users.
  - **Vercel WAF rate limiting** — a firewall is included on Hobby but its rule budget is not the tool for per-user quotas, and it is not where the money is spent.
  - **In-memory counters** — reset on every cold start; worse than nothing because it looks like protection.
- **Also set:** a **hard spend limit** in the model provider's dashboard and a call/credit limit with Nuitee. Those, not the app, are the real ceilings on abuse.
- **MVP → production:** no change until abuse is real; then the counter moves to a managed limiter without touching the screen.

### 3.15 Secrets — environment variables only, and almost none exist

- **Forced by:** the operating rule that keys never reach the browser.
- **The complete set:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (public by design — D21, also used by browser Auth), `MODEL_API_KEY`, `MODEL_ID`, `MODEL_BASE_URL`, **`HOTEL_API_KEY`**, **`HOTEL_API_BASE_URL`** (default `https://api.liteapi.travel/v3.0`), and, when the planned guardrail lands, `SUPABASE_SERVICE_ROLE_KEY` and `RATE_LIMIT_SALT`. `WEATHER_API_KEY` only if Open-Meteo is monetised; the own-gateway keys: `STRIPE_SECRET_KEY` (server-only) and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (public by design); and the Composio key `COMPOSIO_API_KEY` (server-only; the Gmail connector must remain enabled). The Google OAuth client ID and secret are configured in Supabase Auth, not app environment variables. User passwords are sent over HTTPS to Supabase Auth and are never app environment variables.
- **Server-only:** `HOTEL_API_KEY` is read by route handlers and never prefixed `NEXT_PUBLIC_`; the browser calls our routes, not Nuitee.
- **Rejected:** any key in client code, any key in a commit, any key in a URL.
- **MVP → production:** values change, names do not; sandbox→live is one value.

### 3.16 Observability — Vercel logs and one error table

- **Forced by:** Q7 shows a generic message, so the operator must have a real reason somewhere. **Hobby keeps only 1 hour of runtime logs** (verified, §9), which is too short to debug a report from yesterday — hence `gen_error`.
- **Rejected:**
  - **Sentry** — genuinely better, but a third vendor and an install for an app with one flow; add it the first week it is missed, not before.
  - **A log drain** — Pro-only and unnecessary.
  - **Vercel Analytics** — 50 k events is plenty, but it measures page views, not the PRD's metrics, which are audits and test runs.
- **MVP → production:** add Sentry (additive) or Pro logs, no code change to the screen.

### 3.17 Testing — `node --test` for units, `@playwright/test` for the one flow

- **Forced by:** the PRD's metrics are testable assertions (16 bad submissions, 20-trip audits, 100 % labelling, the labelled weather gap, the generic message on generation failure), and the operating rules require a test that would fail if the feature were wrong.
- **What gets a unit test:** date bounds (incl. checkout = end + 1), the three Zod schemas, the occupancy splitter (adults/children/rooms and the 5-room/9-guest limits), the offer ranking, the per-night average, the photo URL policy and caps, the caption fallback, the label post-check, the xlsx row builder, and the PDF page/label builder (parse the produced bytes and assert page count, key strings and the photo placeholder).
- **What gets an end-to-end test:** one real trip at 375 px and 1440 px, the bad-submission set from metric 4 (incl. missing child age, 6 rooms, 10 guests), the hotel list rendering from a recorded sandbox response, selecting an offer and verifying a price from a mocked prebook, a forced rates outage producing a labelled "hotels unavailable" state while the plan still renders, a forced prebook price change showing the new price, the photo gallery and dialog (open, next/prev, Esc, focus return, alt text, 44 px controls at 375 px), both downloads producing openable files with every label, a forced weather failure producing a **labelled plan**, and a forced generation failure showing the exact generic string.
- **Auth verification:** use mocked Auth responses for password registration/sign-in, successful redirects, callback handling, header session states and sign-out; with Supabase email enabled, exercise confirmation without persisting a password in app tables. Test the header at 375 px and desktop width. Google OAuth requires its provider setup; do not treat mocked calls as proof of live provider configuration.
- **One live smoke test, not part of `npm test`:** `node scripts/hotel-smoke.mjs` hits the sandbox places → hotels → rates → details → prebook path and prints counts, prices and photo counts. It is manual because it spends vendor calls and depends on inventory for a date; its output goes into `WORKLOG.md`.
- **No booking test existed, deliberately** — there was no booking code (C10). *(Superseded 10 Dec by Q44: a booking test exists.)*
- **Why not Vitest:** the repo's `test` script already points the built-in runner at a TypeScript file (`node --test lib/board.test.ts`), so the zero-dependency runner is the natural fit; `@playwright/test` is added because `playwright-core` alone ships no test runner.
- **Rejected:** a component-testing setup for a page with no components worth isolating; manual QA as the primary evidence.
- **MVP → production:** no change.

### 3.18 Analytics — not yet

- **Forced by:** nothing. The PRD's success metrics are manual audits on 20 trips and 5 test users, not traffic counts.
- **Rejected for now:** an analytics SDK and a consent banner on a page with no accounts. Add Vercel Web Analytics (50 k events, free) if you want to see landing-page traffic; it is one line.

### 3.19 Hotels — Nuitee Connect (LiteAPI v3.0), added 1 Dec 2026

- **Forced by:** C3 (hotels are live), C9 (no invented hotel facts), PRD Q16–Q26. Booking and payment are in scope via Q44.
- **Choice:** Nuitee Connect's LiteAPI v3.0, base `https://api.liteapi.travel/v3.0`, auth header `X-API-Key`. `connect.nuitee.com` is the dashboard, not the API host (verified: it 307s to `/login`). The key lives in `HOTEL_API_KEY`, server-side only.
- **The four steps, exactly as the member specified, with what the sandbox actually returned on 1 Dec 2026:**
  1. **Find destination** — `GET /data/places?textQuery=<q>`. Requires `textQuery`; `type=CITY` returns 500, `type=locality` returns 200. The response has `placeId`, `displayName`, `formattedAddress`, `types` — **no coordinates**.
  2. **Find hotels** — `GET /data/hotels?placeId=<id>&limit=…`. Returns id, name, stars, rating, address, latitude/longitude, `main_photo`, description. Also accepts comma-separated `hotelIds` for the merge in step 3.
  3. **Rates** — `POST /hotels/rates` with `checkin`, `checkout`, `currency` (the plan's chosen currency), `guestNationality`, `occupancies`, and either `placeId` or `hotelIds`; `maxRatesPerHotel: 1`, `roomMapping: true`, `limit` for a listing. Sandbox returned 5 hotels and multiple room types; the same search in INR, CAD, AUD and EUR returned totals in each requested currency. **The response contains only `hotelId` and `roomTypes` even with `includeHotelData: true`** (verified both by placeId and by hotelIds), so the server always merges content from step 2. An offer's ID is `roomTypes[].offerId`.
  4. **Prebook** — `POST /rates/prebook` with `{ "offerId": … }`. Sandbox returned 200 with `prebookId`, final `price`, `currency`, `priceDifferencePercent`, `cancellationPolicies`, `paymentTypes`. Prebook is the only price treated as final (A27). The route refuses a prebook currency different from the plan's currency.
  4b. **Booking (added 10 Dec 2026, Q44)** — after the prebook of the selected offer, the traveller pays with the own gateway (Stripe, test mode for the sandbox), then a booking form collects the traveller's details (firstName, lastName, email and phone for the holder; firstName, lastName and email for each room's guest entry), then the hotel API's `POST /rates/book` (base `https://book.liteapi.travel/v3.0`, `X-API-Key` header) is called with `{prebookId, holder, guests, payment: {method: "CREDIT_CARD", billingInfo: {…}}}}`. The booking's `bookingId`, status and dates are stored in a new `bookings` table. Sandbox bookings use the test card `4242…` (any CVV, future expiry). *(Implementation note 12 Dec: the sandbox key rejects `CREDIT_CARD` with `4003 invalid payment method`, so sandbox bookings use `ACC_CREDIT_CARD` (verified: bookingId returned, status CONFIRMED). Live uses `CREDIT_CARD` + `billingInfo`; enabling it on the live key is UNVERIFIED. The card form is the own-gateway UI; the Stripe SDK is not required because the book API takes the card via `billingInfo`.)*
  5. **Photos (added 1 Dec)** — `GET /data/hotel?hotelId=…` returns 200 with `hotelImages` (57 for the tested hotel, each with `url`, `urlHd`, `caption`, `order`, `defaultImage`) and `rooms` (7, each with `id`, `roomName`, `photos[]` with `url`, `imageDescription`, `mainPhoto`). A rate object carries `mappedRoomId` (e.g. `620438`), which matched the room `id` exactly, so the selected offer's room photos are those of that room. The app fetches details only when a gallery opens, caps at 12 hotel photos and 4 room photos, caches 5 minutes, and returns Nuitee URLs to the browser rather than proxying bytes. Image URLs tested: `200`, `image/jpeg`, 0.3–0.5 MB.
- **Occupancy mapping (Q16, Q17):** `occupancies` is an array with one object per room: `{ adults: n, children: [ages…] }`. The form's displayed summary is the source of truth, and the same array is sent to rates and shown back to the traveller. Auto-split: adults distributed as evenly as possible; children assigned to rooms in order; 1–5 rooms, 1–9 guests, rooms ≤ adults, child ages 0–17 enforced before any call (A25).
- **Ranking:** sort live offers by purpose (Q19) — leisure: rating desc then price asc, central first; work: rating desc then price asc with quiet/business signals only where the hotel data has them. Never synthesize a rating or a "distance to centre" that Nuitee did not return.
- **Price (Q21, Q34):** take the `offerRetailRate` total in the currency the request asked for. Show it as the stay total, compute "about X per night" as `total / nights` and label it an average, and render the `taxesAndFees` array as returned. **No conversion**, no invented fee, no range. If the response currency is not supported or not the requested one, show no price and a labelled error rather than converting. The screen formats with the currency symbol and shows the ISO code; Excel and PDF use ISO codes because the standard PDF font has no ₹ glyph.
- **Budget filter and recommendation (Q37):** offers are filtered by `perNight` against `budgetMin`/`budgetMax` (blank = unbounded). Out-of-range offers are withheld and counted; "Show all offers" is client-only view state. In-range recommendation is deterministic: highest `rating / perNight`; tie higher rating, then lower total; no ratings → cheapest. No in-range offers → nearest above/below, no badge. The badge never auto-selects or prebooks.
- **Caching:** a short-lived server cache (in-memory per instance, 5 minutes) keyed by `placeId + checkin + checkout + occupancy + nationality + purpose + currency`; the budget range is applied after the cache, so narrowing it never spends another call. it exists to stop double searches from double clicks, never to show a stale price without a timestamp. No offer is written to the database; only the chosen hotel snapshot is stored on the plan (id, name, photo, stars, rating, address, total, per-night, currency, taxes, offer id, prebook id, verified time).
- **Failure modes, each a labelled state and never the generic failure:**
  - Places search fails → the type-ahead falls back to the existing Open-Meteo geocoder; hotel search then falls back to `cityName + countryCode` instead of `placeId`.
  - Rates return no hotels → "No hotels available for these dates. Try changing dates or rooms." The itinerary still generates.
  - Rates time out (timeout 15 s; docs recommend 6–12 s) → same empty state with "Search timed out — try again."
  - Prebook fails or the offer expired → the hotel returns to "price not verified", with "Search again to refresh this offer."
- **Timeouts and function budget:** places 5 s, hotels content 10 s, rates 15 s, prebook 20 s, model 120 s. The route that runs them has `maxDuration = 300`; no single action chains more than one slow call plus one content merge.
- **Cost control:** hotel search is user-initiated and rate-limited per IP (proposed 20 searches/hour, 60/day). Places calls are quoted at **$0.01 per request** on the docs page; rates/prebook pricing was not read (`UNVERIFIED`). This is the first vendor where repeated clicks cost money per call, so the button is disabled while a search is in flight and repeated identical requests hit the 5-minute cache.
- **Sandbox vs live (Q24):** the deployed app uses the supplied `sand_` key until a live key is provided. The hotel section carries a visible "Sandbox rates — test bookings only" note, and every price is still the real sandbox response, not a mock. Swapping to live is one env var.
- **Rejected:**
  - **Model-generated hotel names with live price lookup only** — the name would still be invented and might not exist in Nuitee; Q20 requires the list itself to be live.
  - **Per-day hotels** — multiple offers, multiple prebooks, multiple check-ins; one hotel per trip is what a traveller books (Q20).
  - Booking endpoints were out of scope (C10, Q22). *(Superseded 10 Dec by Q44: the booking uses the hotel API's `/rates/book` with an own-gateway card payment.)*
  - **Caching offers in Supabase for hours** — a stale hotel price is worse than no price (C9).
- **MVP → production:** swap the sandbox key for a live key, remove the sandbox note, and confirm Nuitee commercial terms (PRD §8). Code unchanged.

### 3.20 Photo gallery and viewer (added 1 Dec 2026)

- **Forced by:** PRD Q27, Q28, Q33 and C1 (phone-first). No new vendor and no new dependency.
- **Data flow:** the hotel list shows Nuitee's `main_photo` with fixed width/height and `loading="lazy"`. Opening "View photos" calls `GET /api/hotels/photos?hotelId=…`; the server calls `/data/hotel` once, validates every URL's host (public HTTPS only; private and local hosts refused), caps to 12 hotel images, and returns room photo groups keyed by room ID. The selected offer's `mappedRoomId` picks its room group (up to 4). The response is cached 5 minutes in-process.
- **Rendering:** grid of fixed-aspect thumbnails, `width`/`height` set to prevent layout shift, `loading="lazy"`, `decoding="async"`, and an `onError` that swaps a neutral "Photo unavailable" tile instead of a broken-image icon. Captions become `alt`; a missing caption falls back to "Hotel photo" or the room name (Q28).
- **Viewer:** a client component using the native `<dialog>` element — no portal library. It shows the image, caption, "3 of 12", previous/next buttons, and a close button; supports `Esc`, `ArrowLeft`/`ArrowRight`, focus trap within the dialog and focus restore to the opening thumbnail; locks background scroll; keeps controls at least 44 px at 375 px; uses `urlHd` only when a wide viewport has bandwidth headroom, otherwise the already-cached `url`.
- **Rejected:**
  - **A gallery library (lightbox npm package)** — a dependency for a dialog, arrows and focus handling the platform already provides.
  - **Proxying images through Vercel** — page weight and function cost for no benefit; the browser can fetch the public URLs directly.
  - **Hotlinking with no host check** — the server refuses non-HTTPS, local and private hosts so a malformed supplier response cannot inject an arbitrary URL.
  - **Downloading or rehosting photos** — explicitly out of scope (PRD §5).
  - **Embedding galleries in the PDF** — one photo only, to keep the file printable (Q30).
- **Failure:** details call fails → the card's main photo remains, the gallery shows "More photos are unavailable right now"; the plan and price are unaffected. Room with no photos → "Room photos unavailable" (Q27).
- **Performance:** up to 12 images × ~0.5 MB is ~6 MB if every thumbnail is scrolled into view; lazy loading, the 5-minute cache and the per-gallery fetch keep the initial page to one image per card. No image is requested until the traveller opens the gallery.
- **MVP → production:** no change; a responsive image CDN is a later, additive optimisation.

---

### 3.21 Agentic refinement loop (added 15 Dec 2026)

- **Forced by:** PRD Q49, Q50.
- **Endpoint:** `POST /api/v1/plans/{plan_id}/refine` (internal token). Body: `{plan_id, message, overrides?}`. The message must be non-empty and at most 500 characters; `overrides` are the plan inputs the user also changed (start, end, pace, interests, currency). The destination stays locked to the stored plan.
- **Behaviour:** load the plan row; merge the overrides with the stored inputs and validate with the existing input contract (Q9 date rules, currency enum, etc.); run the existing agent loop (resolve_place, get_weather, search_hotels) with the message as a refinement instruction; the model returns a plan matching the Plan schema; the label check runs. Save the refined plan as a **new version** (new plan id); the previous version stays saved.
- **Hotel and routes:** if a hotel is selected, re-run the route pass (`route_plan`) after the plan update, because day routes depend on the hotel's coordinates; the chatbot may also change the hotel (choose another offer from the search results). Selected hotels, prior offers (merged/deduplicated) and unchanged day assignments are preserved unless the instruction changes them; offers found for additional places are surfaced in the Hotels section and summarised in the chat reply. Selection, verification and prebook stay manual. See §3.23 and PRD Q51–Q56.
- **Chat transcript:** messages and refinement instructions are stored with the plan in a new additive `chat` column (list of `{role: "user" | "assistant", text: string, planId?: string}`). The assistant summary for a hotel search names the hotels found for the place and points to the Hotels section.
- **Chat UI:** client component in the plan result area: a collapsible chat panel and a fixed chat bar; an unparseable request returns a clear message and changes nothing.
- Rejected: in-place edit (violates Q13 as amended); reusing the stored plan without re-running research (Q50).
- **Implementation status:** completed locally on 18 Dec (route item 9, Step 29–32 of the implementation plan).
- **MVP → production:** no change.

---

### 3.22 Starting-location map search fallback (added 18 Dec 2026)

- **Forced by:** the member reported "Location search is unavailable." in the Starting location box on 18 Dec. Photon (`photon.komoot.io`) refused connections while OSM Nominatim answered.
- **Change:** `search_locations` tries Photon first; if Photon fails (connection error, timeout, 4xx/5xx, invalid JSON) it falls back to Nominatim (`NOMINATIM_BASE_URL`, default `https://nominatim.openstreetmap.org`), throttled to at most one request per second with the same `Travio travel planner` User-Agent, then filtered and cached exactly as before (`location_cache`).
- **Rejected:** returning an empty list instead of an error (hides outages); making Nominatim primary (Photon's type-ahead ranking is faster when it is up).
- **MVP → production:** no change; set `NOMINATIM_BASE_URL` to a self-hosted instance if needed.

### 3.23 Multiple hotels / split stays and chat-discovered offers (added 19 Dec 2026)

- **Forced by:** PRD Q20 as amended and Q51–Q56 (multi-hotel chat selection and day changes clarified by the member).
- **Data model:** the `plans` row stores `hotels` (selected offer snapshots, legacy `hotel` mirrors the first), `hotel_offers` (every offer from the agent's/traveller's searches, deduplicated by `offerId`+`hotelId`, with search place/day context) and `chat`; `plan.days[].hotelId` may reference either `offerId` or `hotelId`. A single resolver maps both aliases; validation, selection lookup and route anchoring must use both, not break after the first key.
- **Refine behaviour:** `POST /api/v1/plans/{id}/refine` loads the stored row; builds refinement context including current selected hotels, existing offers and per-day `hotelId` assignments alongside the day summary and instruction; runs the agent loop (searching an extra place via `search_hotels(place=...)` when asked); merges the new run's offers with the stored `hotel_offers` (deduplicated) instead of discarding them; preserves the stored selected `hotels`/legacy `hotel` and any unchanged day assignments; validates with the merged known-hotel set; recomputes day routes from each day's assigned selected hotel; stores the user message and an assistant summary that names the hotels found for the additional place (names, place, price, count) and points to the Hotels section; saves a new plan version with the chat transcript.
- **New endpoint:** `POST /api/v1/plans/{id}/day-hotel` (internal token), body `{date, hotelId?}` where `hotelId` is an `offerId`/`hotelId` from `hotel_offers` or `hotels`, or null to clear. Validates the date exists and the reference resolves; updates `plan.days[].hotelId`; persists the plan; recomputes routes (a route failure keeps the day assignment and marks routes unavailable); returns the updated row. Unknown date or unknown hotel returns 400 and changes nothing.
- **UI — Hotels section:** after a plan is generated or refined in the active session, `HotelSection` seeds its offers from `row.hotel_offers`, grouped by searched place/day, each card with the existing offer facts and a **Select & verify** button. Selecting adds the verified snapshot to `hotels` without removing other selected hotels. On a fresh app URL load/refresh the zero-state rule still starts with cleared search results; once a refinement returns a new row in that session, its offers are shown rather than hidden by the reset.
- **UI — day rows:** each day shows its hotel by resolved offer/selected name, or "not selected yet" (offer referenced but not selected) / "no hotel assigned" (none). A day picker lists selected stays and searched offers; changing calls the day-hotel endpoint and updates the plan row in place, scrolling/updating the day's route view.
- **Chat UI:** the assistant message appears in the stored transcript and names the new options; it links or clearly points to the Hotels section. Existing selection/verification/prebook remain manual there; no inline booking control in chat is required.
- **Tests required:** agent `search_hotels` with `place`; refine preserving/merging offers, selected hotels and day assignments when a later refine omits hotel search; ID alias resolution for both `offerId` and `hotelId` in validation/routes/selection; day-hotel endpoint validation/persistence/route recompute; Playwright flow where a chat request for a second place shows selectable offers in Hotels, selecting adds a second hotel, the day picker changes a day's hotel, and refresh returns to the zero state. Multi-hotel test rows must use real-shaped distinct `offerId` and `hotelId` values.
- **Rejected:** showing offers only inside the chat transcript (the member chose Hotels section + chat summary); auto-selecting the agent's hotel (manual selection remains); hiding offers behind the refresh zero state after a refinement in the active session.
- **MVP → production:** no change.

---

## 4. MVP vs production

"Config" means an environment variable, a plan toggle, or a dashboard setting. "Rewrite" means code changes to the shape of the product.

| Layer | MVP (free) | Production (if it ever needs to change) | Type |
|---|---|---|---|
| Frontend | Next.js App Router + TS | same | none |
| Styling | Tailwind | same | none |
| Hosting | Vercel Hobby | Vercel Pro, $20/mo | **config** |
| Server functions | Route handlers, 300 s cap | same | none |
| Database | Supabase Free | Supabase Pro, $25/mo (removes pause, adds backups) | **config** |
| Auth | Optional Google OAuth PKCE and email/password, standalone | same | **config** (Supabase providers, email confirmation and redirect allowlist) |
| Storage | none | none expected | none |
| Model | one mini-tier model | a different model ID | **config** (+ re-test prompts) |
| Weather | Open-Meteo free, 16-day forecast; later days labelled unavailable | paid plan + key **if monetised** | **config** |
| Hotels | Nuitee sandbox key, live rates + prebook; no booking (until 10 Dec 2026) | live Nuitee key + commercial terms | **config** |
| Location search | Nuitee `/data/places` + Open-Meteo geocode for weather | same | none |
| Photos | Nuitee public image URLs + native `<dialog>` viewer | same | none |
| Documents | `exceljs` for Excel, `pdf-lib` for PDF | same | **config** only if a brand font is embedded |
| Validation | Zod | same | none |
| Testing | `node --test` + `@playwright/test` | same | none |
| Rate limiting | Postgres counter (incl. hotel searches) | managed limiter | **config** (small module) |
| Observability | Vercel logs + `gen_error` | + Sentry | **additive** |
| Analytics | none | Vercel Web Analytics | **config** |

**The rewrites, which are the ones that matter:**

1. **Adding per-user ownership to stored plans** (private history, sharing, "email me my plan"). A standalone Supabase Auth session now exists, but does not establish plan ownership. Private plans still require an owner column, authenticated backend verification, owner-aware RLS policies, retention/deletion rules and a migration decision for the existing anonymous rows.
2. **Moving generation off the request path** (background job + polling). Only if a generation ever exceeds 300 s — with one model call for ≤ 31 days it will not, and the fix is a shorter trip cap, not a queue.
3. **Replacing the location model** (curated destinations instead of search). Touches the input, the hotel `placeId`, the weather mapping and every stored plan.
4. **Adding booking/payment** — guest PII, a payment provider, supplier booking calls, cancellations, refunds, PCI scope, and a legal surface. Deliberately excluded (C10, Q22); this would be a new product, not a feature.

**Things that look scary but are not rewrites:** the plan upgrade, the model provider, the weather key, the Nuitee sandbox→live key swap, adding Sentry, adding analytics. Each is a setting.

**Nothing here needs correcting before the first line of code.** The weather horizon and the hotel price source are both settled: weather is a labelled gap (§7.1), hotels are live Nuitee offers (§3.19).

---

## 5. Free-tier limits, and the exact one that forces you off

All figures were verified on 26 Nov 2026 from the pages in §9; the Nuitee row is from the docs read on 1 Dec 2026.

| Service | The real limit | Distance from 300 generations/month | What would force an exit |
|---|---|---|---|
| **Vercel Hobby** | 1 M invocations, 100 GB transfer, 4 CPU-hours, 360 GB-hrs provisioned memory, **300 s max duration**, **1 hour of runtime logs** | Huge. Provisioned memory is the first to move: a 30 s generation on a 1 GB instance is ~0.008 GB-hr, so 360 GB-hrs is roughly **40,000 generations/month** (`UNVERIFIED`: default memory may be 2 GB, which halves it — still ~10× headroom) | Selling access under a free personal tier (Fair Use), or wanting log retention beyond 1 hour |
| **Supabase Free** | 500 MB DB, 5 GB egress, **pauses after 1 week of inactivity**, 2 projects, 1-day logs, no backups | ~10 MB of data, a few hundred KB of egress | **The inactivity pause.** If nobody uses the app for a week, it goes dark until manually restored. Either a daily keep-alive ping, or Pro at $25/mo |
| **Open-Meteo free** | **Non-commercial only**, 10,000 calls/day, 300,000/month, **16-day forecast**, attribution required | ~3,000 calls/month, trivial | **The licence**: the day this is monetised. Then a paid plan + key. The 16-day horizon is handled by the labelled gap (Q7), not by a plan upgrade |
| **Nuitee Connect** | Sandbox key tested 1 Dec; `/data/places` quoted at **$0.01 per request**; rates/prebook pricing and rate limits **not read** (`UNVERIFIED`). Sandbox inventory is test data; sandbox bookings use the test card `4242…`. | ~300 searches + ~300 prebooks/month; places calls are cached, so a few hundred billable calls | A live-key contract, call pricing, or terms that forbid showing supplier prices on a public demo. This is the first vendor billed **per call**, so hotel search is rate-limited (§3.19) |
| **Model provider** | No usable free tier; pay-as-you-go | ~300 calls × a few thousand tokens = **a few dollars/month** (`UNVERIFIED`: depends on model and trip length) | Nothing; it is a line item from day one |
| **Vercel bandwidth** | 100 GB/month | A page and a file are ~1–2 MB; 100 users is a few GB | Not reachable at this scale |

**The honest conclusion:** the free stack holds 100 users with a wide margin. The first real exits are **not load** — they are the Supabase inactivity pause (a reliability decision), the Open-Meteo commercial licence (a business decision), and the Nuitee live-key terms (a commercial decision). Each is a plan/subscription change, not an architecture change.

---

## 6. Cost at 100 users

| Item | MVP | If monetised |
|---|---|---|
| Vercel | $0 | $20/mo |
| Supabase | $0 | $25/mo |
| Open-Meteo | $0 | paid plan (price on their page; not quoted here) |
| Nuitee | $0 on sandbox; places billed per request on live | per the live contract (not quoted here) |
| Model | ~$2–5/mo (estimate) | same |
| **Total** | **≈ $2–5/mo + Nuitee calls** | **≈ $45–50/mo + weather + Nuitee** |

There is no scenario at 100 users where infrastructure is the expensive part.

---

## 7. What the PRD's features specifically demand

### 7.1 The weather horizon — resolved as a labelled gap

The PRD allows a start date up to **two years** away (Q9). Open-Meteo forecasts **16 days** from today, and its historical and climate APIs need the Professional plan (both verified, §9). Under the original Q7 that was a contradiction: most real trips would have produced no plan at all. **The revised Q7 removes it** — a day without live weather is a labelled gap, not a failure.

**How it is built, in three rules:**

1. **Ask only for what exists.** Request weather for the days inside the window; store days outside it as `null`. Never substitute an estimate, a seasonal outlook, or last year's weather.
2. **Pass the nulls to the model.** The prompt receives the weather array with its gaps, and is told: do not describe weather for a null day, and write the exact gap sentence for it.
3. **Check that the gap is visible.** The label check (§3.12) requires the gap sentence whenever a null is present. The renderer prints it on the day, and when the range is only partly covered it states the date where the data stops — otherwise the plan looks like the weather simply disappears.

**What this costs:** nothing. No paid weather plan is needed for the PRD as written, and no extra data path is built. What it gives up is long-range weather — which no free source has and the PRD never promised.

**What would reopen it:** wanting *typical conditions* for far-future dates. That needs the Professional plan and a "typical, not a forecast" label; it is a feature addition, not a fix.

### 7.2 Hotel names, prices and availability are now live (superseded 1 Dec)

The original risk was that model-generated hotel names would be wrong, closed, or non-existent. Q20 removes the model from the hotel entirely: every hotel comes from Nuitee `/data/hotels`, every price from `/hotels/rates`, and every confirmed price from `/rates/prebook`. The model is told it has no hotel data and must not name, price or rate a hotel.

**Remaining risks, and their controls:**
- **Stale price.** Offers are cached for at most 5 minutes and every price carries "searched at HH:MM"; Prebook is the only price shown as final.
- **Sandbox vs real.** Until a live key is set, the page says "Sandbox rates — test bookings only" (Q24, amended 10 Dec).
- **Empty inventory.** No offers is a labelled state, not a failure (A28).
- **Ranking bias.** Sort is deterministic (purpose, rating, price); the app does not invent a rating, distance or star count.

### 7.3 "Assistant chooses the wording" vs "100% labelled"

Q11 hands the wording to the model; metric 8 requires every cost and place to carry a label. Those are compatible only if the label is **checked after generation** (§3.12) and **written in code when missing**. If you would rather have fixed warnings with model prose around them, that is a smaller, safer product — and it is a PRD edit, not a stack change.

### 7.4 Regenerate replaces the shown plan, and the previous one stays saved

Q13 says regenerate replaces the plan on screen; the 26 Nov amendment keeps the previous plan in the saved list. The browser holds the selected plan and its chosen hotel snapshot; regenerating loses neither from history. Metric 10 checks that the new plan is the one shown and that the old one is never silently restored as current.

### 7.5 Public endpoints that spend money

No accounts (Q1) plus a model call and up to two Nuitee calls per search means the endpoints are a wallet. §3.14's counter, the per-IP hotel-search limit, the 5-minute offer cache, the disabled-while-searching button, and the providers' hard spend limits are the guards. None can be skipped.

### 7.6 One Supabase project, two environments

C7 means dev and prod share a project if both are hosted. The stack avoids that entirely: **local Supabase in Docker for development, the single hosted project for production, migrations as the only bridge.** The second free project stays unused, as you asked.

### 7.7 The month-long JSON

A 31-day plan with prose is roughly 20–40 KB of JSON — well within one model call, within the 300 s function limit, and within the 2 MB response the browser can comfortably handle. No streaming needed; but the UI must show progress after ~1 s or the wait feels broken.

### 7.8 Sandbox and live hotel data are not the same product

The supplied key starts with `sand_` and returns test inventory. Displaying it to a real traveller as a real booking price would be false. The build therefore: (1) shows a "Sandbox rates — test bookings only" note next to the hotel prices while that key is in use; (2) sandbox bookings use the test card `4242…` (any CVV, future expiry); (3) treats the key switch as configuration with no code change. Before any public launch with real prices, the member supplies a live Nuitee key and live Stripe keys, and the note is removed.

### 7.9 PDF generation is bounded work, not a browser print job

The PDF is text plus one image, built in memory by `pdf-lib`. No headless browser, no queue, no 300 s risk: a month-long plan is a few hundred text lines and a dozen pages. The only network call is one image fetch with a 5 s timeout, and its failure degrades to a placeholder (Q30). The risk that remains is typographic and legal, not technical: the standard PDF font will not match the screen's brand pairing unless a licensed font file is supplied (A32), and embedding a supplier photo depends on Nuitee's image terms (A31). Both are config/content decisions, not architecture changes.

### 7.10 Photos are the supplier's, and the app only displays them

No gallery is stored, cropped or rehosted: the browser loads Nuitee's public URLs, and the server returns a validated URL list. That keeps egress off Vercel and avoids a copyright claim built on copies. What the app cannot control: image availability (a URL can 404 later), missing captions, and supplier photo quality. The fallbacks are explicit tiles and text (Q27, Q33), never a stock substitute that pretends to be the hotel. PDF embeds one photo, so the "copy" is inside a document the traveller requested — the exact permission question is in PRD §8.

### 7.11 A recommendation is a rule, not a claim

"Best value in your range" is computed only from supplier rating and per-night price. It is not a quality endorsement, not personalised, and not a booking. The badge never selects the hotel; selection and Prebook stay explicit. If the range has no match, the app says so and shows nearest offers rather than widening silently (Q37, A35).

---

## 8. The decision most expensive to reverse

**The original answer was "stateless: no identity, no stored plans". That has already been reversed (D21, 26 Nov).** Plans are stored anonymously in one `plans` table and the previous plan survives a regenerate. What remains expensive is **identity**, not storage:

- Every saved plan is anonymous. There is no way for a traveller to claim "my trips", share a plan, or synchronise between devices, because there is no user record to attach it to.
- The standalone Google sign-in is implemented, but stored plans remain anonymous. Adding private "my trips" later means linking authenticated identities to backend requests, owner-aware RLS, retention/deletion rules, and deciding what happens to existing rows.
- The hotel snapshot adds a second reason to want identity: "the hotel I verified last week" cannot follow a traveller to another device.

At 100 users, adding identity later is roughly one to two weeks of code, and the anonymous plans can be adopted with a token in the URL if done early. Deciding against it is acceptable; deciding against it **implicitly** is what costs.

**Deliberately excluded, and the most expensive to add later: booking and payment.** Not because the code is huge, but because it introduces guest PII, a payment provider, supplier booking calls, cancellations, refunds, PCI scope and a legal surface. Q22 keeps it out until the member asks for a different product.

The runner-up was the 16-day weather promise (§7.1), now a labelled gap. The hotel-price risk is now controlled by live data and Prebook (§7.2). Nothing else here is close.

---

## 9. What I verified, and what I did not

Read on 1 December 2026, and exercised against the supplied sandbox key (`sand_20787090-…`) from this machine:

- **Nuitee docs** — `/reference/get_data-places` (requires `textQuery`; optional `type`; Place IDs) and `/reference/post_hotels-rates` (base `https://api.liteapi.travel/v3.0`, `X-API-Key`; required `checkin`, `checkout`, `currency`, `guestNationality`, `occupancies`; multi-room occupancies; `placeId`/`hotelIds` search; `maxRatesPerHotel`; `roomMapping`; `includeHotelData`; prebook is the final price check).
- **`connect.nuitee.com`** → `307` to `/login`; it is the dashboard, not the API.
- **`GET /data/places?textQuery=Paris`** → `200` with multiple `placeId`s; `type=CITY` → `500 5001`; `type=locality` → `200` (used for the type-ahead).
- **`GET /data/hotels?placeId=…&limit=8`** → `200` with 8 hotels carrying name, stars (3–5), rating (8.1–9.2), address, lat/lon and photo.
- **`POST /hotels/rates`** with 3 hotel IDs, 2 rooms (2 adults + child age 8; 2 adults), USD, `guestNationality=IN`, 15–17 Jan 2027 → `200`; 2 hotels priced; offer IDs present; stay totals `USD 903.53` and `USD 1518.65`; board `RO`; refundable tags `NRFN`/`RFN`.
- **`POST /hotels/rates`** by `placeId`, `limit=6`, `includeHotelData=true` → `200`; 5 hotels; response keys only `hotelId`, `roomTypes`, `et` — **no hotel content**, despite `includeHotelData`.
- **`GET /data/hotels?hotelIds=a,b`** → `200`; 2 hotels with content. This is the merge path.
- **`POST /rates/prebook`** with one `offerId` → `200`; `prebookId` present; final price `USD 1807.06`; `priceDifferencePercent: 0`; `refundableTag: NRFN`; no guest data sent, nothing booked.
- **Currency check, 1 Dec** — the same 2-room Paris search in **INR/CAD/AUD/EUR** → `200` with `offerRetailRate` `INR 104,392.89`, `CAD 1,598.86`, `AUD 1,688.11`, `EUR 1,026.46`; an INR prebook → `200`, `price: 104392.89`, `currency: "INR"`, `prebookId` present.
- **`GET /data/hotel?hotelId=lp1beec`** → `200`; **57** `hotelImages` (url, urlHd, caption, order); **7** `rooms`, each with `id`, `roomName`, and `photos[]`; the cheapest rate's `mappedRoomId` `620438` matched a room whose `roomName` is "Classic Double Room" and which has 4 photos.
- **Photo URLs** — `https://static.cupid.travel/hotels/528466229.jpg` → `200 image/jpeg 493,837` bytes; `https://static.cupid.travel/rooms-large-pictures/497909693.jpg` → `200 image/jpeg 334,316` bytes.

Read on 26 November 2026:

- **Open-Meteo API docs** — `forecast_days` 0–16, default 7; `past_days` 0–92; geocoding, historical, climate and seasonal APIs listed; `apikey` "only required to commercial use".
- **Open-Meteo pricing** — free tier is **non-commercial**, 600 calls/min, 5,000/hour, 10,000/day, 300,000/month; commercial plans 1M / 5M / 50M calls per month; "Historical, climate, ensemble, and satellite radiation APIs require the Professional API Plan or higher"; data is **CC BY 4.0**, attribution mandatory.
- **Vercel function duration docs** — Hobby default and maximum **300 s**; Pro 800 s, 1,800 s extended beta.
- **Vercel pricing** — Hobby: 1 M invocations, 100 GB fast data transfer, 4 CPU-hours, 360 GB-hrs provisioned memory, **1 hour runtime logs**, 50 k Web Analytics events; Pro $20/mo.
- **Supabase pricing** — Free: 500 MB DB, 5 GB egress, 1 GB storage, 50 k MAU, unlimited API requests, **paused after 1 week of inactivity**, **2 active projects**, 1-day logs, no backups; Pro $25/mo, never paused, 7-day backups.

**Nuitee facts taken on trust from the docs page, not tested:** `$0.01` per places request; the rates/prebook call price (not stated on the pages read); production rate limits; whether the sandbox has all markets; whether `retailRate.total` always includes every tax. The table in §5 marks each.

`UNVERIFIED` (not read on a vendor page, and should be checked at build time):

- Vercel Hobby's Fair Use terms as they apply to a commercial product — confirm before selling access.
- Default function memory size, so the 360 GB-hrs → generations figure in §5 is an estimate.
- Model provider token costs and the exact current model ID.
- Open-Meteo's paid plan prices (the page lists tiers, not amounts, in the text fetched).
- `exceljs`'s current maintenance state.
- Nuitee rates/prebook per-call pricing and live-key terms (PRD §8).
- Whether the sandbox key may be used on a public deployment under Nuitee's terms; the member supplied it for this app, but the contract was not read.
- That `pdf-lib` produces a valid A4 PDF with an embedded JPEG on this Vercel runtime — chosen on capability and dependency profile, **not yet run**. The build must open the generated file before calling the PDF done.
- Nuitee's permission to embed a supplier photo in a generated PDF (PRD A31, §8).
