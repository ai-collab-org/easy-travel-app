# TECH-STACK — Easy Travel AI Agent App

**Status:** DRAFT, v1 · Written 26 November 2026 · Inputs: `PRD.md` (Rev 5, all questions decided) and **100 users**.

This document answers one question: **what do we build it with, and why that?** Every choice below is paired with the PRD constraint that forced it. Where a choice is only a preference, it is labelled as one and it is not in the stack.

> **Amendment, 26 Nov 2026 (after the build instruction).** Plans are now stored in Supabase and read with the publishable browser key. This supersedes §3.5's service-role-only access and §3.6/§3.7's "nothing stored". One table, `plans`; RLS on; anon select/insert/update/delete; grants in the same migration. There is still no auth, so anyone with the project URL and that publishable key can read, insert, update and delete every saved plan. The model key, if added later, stays server-side. With no model key configured, the app falls back to a clearly labelled built-in sample — the model path is implemented but has not been run.

> **The weather collision is resolved by the revised Q7.** The free weather source forecasts **16 days**; the PRD allows trips starting up to **two years** out. Under the revised Q7 the app no longer refuses those trips: it generates the plan and marks the days without live weather as unavailable. §7.1 describes the behaviour and the three rules that keep the gap honest. **No paid weather plan is needed for the PRD as written.**

**Verified or not.** Every vendor limit quoted here was read from the vendor's own page on 26 Nov 2026 and the page is named in §9. Anything I could not verify is marked `UNVERIFIED`.

---

## 0. The scale, in one line

100 users, roughly 3 plans each, is **~300 generations a month** — a few thousand weather calls, a few hundred file downloads, and a database that holds one small table. Every hard limit on the free tiers is one to three orders of magnitude away from that number. **Nothing about 100 users forces a paid plan.** What forces a paid plan is a licence term, a retention limit, or a feature the free tier does not cover — and §5 names each one.

The stack that follows is therefore chosen for the cheapest thing that works, not for headroom.

---

## 1. The constraints that decide the stack

| # | Constraint (from the PRD) | What it rules out |
|---|---|---|
| C1 | **100 users**, not "web scale" | Queues, Redis, read replicas, a worker fleet, Kubernetes, CDN tuning, multi-region |
| C2 | **One screen. No accounts. Nothing stored** (Q1, Q4) | Authentication, user tables, sessions, file storage, a saved-plans table |
| C3 | **One live lookup: weather** (Q2) | A second integration, an API gateway, an aggregation layer |
| C4 | **Structured plan**: per day, hotel name/area/band, meals, travel time, one USD figure, prose (Q5, Q8) | A free-text prompt with no schema — the output must be machine-checked |
| C5 | **≤ 1 month, one destination** (Q5, Q6, Q9) | Streaming, background jobs, pagination, chunked generation |
| C6 | **Download as an Excel file** (Q4) | Object storage — the file is built in memory and returned |
| C7 | **One Supabase project only** (your brief) | A dev project, a staging project, branching |
| C8 | **Free tier until proven otherwise** | Anything whose free tier is a 14-day trial |

---

## 2. The architecture, in one picture

```mermaid
flowchart LR
  B[Browser<br/>one screen] -->|GET /api/locations?q=| N[Next.js on Vercel]
  B -->|POST /api/itinerary| N
  B -->|POST /api/export| N
  N -->|cache + rate limit| S[(Supabase<br/>Postgres)]
  N -->|geocode + weather| W[Open-Meteo]
  N -->|one structured call| M[Model provider]
  N -->|.xlsx bytes| B
```

Three endpoints, no database reads from the browser, no server state:

1. `GET /api/locations?q=` — type-ahead. Geocodes the query, caches the result, returns up to 8 places with name, region, country, coordinates and timezone.
2. `POST /api/itinerary` — validates the form, fetches weather for the days inside the forecast window, builds the prompt, calls the model once, validates the JSON against a schema, runs the label check, returns the plan. Days outside the window come back as `null` and are labelled, not dropped (Q7).
3. `POST /api/export` — takes the plan JSON the browser already holds, validates it again, and returns an `.xlsx` file. No second model call, nothing stored.

Why three and not one: the type-ahead fires on every keystroke and must be cheap; the itinerary is the expensive, slow call; the export must be deterministic and must not re-generate (Q13 says regenerating replaces the plan, so exporting must never become a hidden regeneration).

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

### 3.5 Database — Supabase Postgres, one project, server-only access

- **Forced by:** C7 (one project), and three things that genuinely need to survive between requests: a geocoding cache, the rate-limit counters, and a minimal error log. The app does **not** need a plans table (Q4).
- **What is in it — three tables and nothing else:**
  - `places` — cached geocoding results: name, region, country, lat, lon, timezone. Makes the type-ahead instant after first search and keeps the weather call to one.
  - `rate_limit` — hashed IP, window start, count. The only abuse control (see 3.14).
  - `gen_error` — timestamp, error class, stage (`weather` / `model` / `schema` / `labels`). **No location, no dates, no preference, no plan.** This exists because Q7 shows the traveler a generic message when generation fails; without it, nobody can ever tell why. Weather gaps are logged here as a **warning**, not an error: a rise in them is the signal that the forecast window is being hit.
- **Access:** service-role key from the route handlers only. **No Supabase client in the browser, so the publishable key is never shipped at all.** RLS is enabled on all three tables with no policies: even a leaked anon key reads nothing.
- **Rejected:**
  - **No database at all, JSON file in the repo** — cheapest, and genuinely enough for the 100-user scale. Rejected only because the destination list and the rate limit are better off changeable without a redeploy, and because your brief specifies one Supabase project. If you would rather drop the database entirely, this is the one layer that can go without touching the screen.
  - **SQLite on a volume** — serverless has no persistent local disk.
  - **Firebase / a document store** — wrong shape for a cache and counters, and a second vendor.
  - **Neon / Turso** — second vendor for no gain.
  - **A second Supabase project for dev** — forbidden by your brief, and it would waste the two-project allowance.
- **Dev vs prod on one project:** `supabase start` runs the whole stack locally in Docker; the only hosted project is production; migrations live in `supabase/migrations` and are applied to it with `supabase db push`. Dev data never touches the hosted project. The two-project allowance stays unused.
- **MVP → production:** no schema change. Plan upgrade removes the pause (§5).

### 3.6 Authentication — none, and that is the design

- **Forced by:** Q1 (the traveler) and Q4 (download only, nothing stored). There is no user record, no session, and nothing to protect per person.
- **Rejected:**
  - **Supabase Auth** — it would create a user table, an email flow and a privacy surface for a product that never needs to know who you are. It is the classic "we might need it later".
  - **Anonymous sessions** — same cost, no benefit.
- **The only auth-like concerns left:** protecting the model budget (rate limiting, §3.14) and protecting the admin surface (the Supabase dashboard, which is the member's login, not the app's).
- **MVP → production:** no change. **If history or sharing is ever added, this is the largest change in the document — see §4 and §8.**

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
- **Per-day volume (A19):** the number of items a day carries is copied from the supplied sample itinerary and pinned in the prompt, not left to the model to choose.
- **MVP → production:** model swap = one env var. Prompt re-tuning = a re-test, not a rewrite.

### 3.9 Weather — Open-Meteo

- **Forced by:** C3 (one live lookup), C8 (free), and the need for daily max/min, a weather code and precipitation probability for arbitrary coordinates.
- **Choice:** Open-Meteo's forecast endpoint (`/v1/forecast`, `forecast_days` up to **16**, verified).
- **Rejected:**
  - **OpenWeatherMap free** — 1,000 calls/day is enough at this scale, but it needs a key, a signup and a card on file later; Open-Meteo needs none for evaluation.
  - **WeatherAPI / Tomorrow.io** — same, plus tighter free tiers.
  - **Scraping** — fragile and against terms.
- **Two terms to respect, from their own pages:** the free tier is **non-commercial** and rate-limited to **600 calls/min, 5,000/hour, 10,000/day, 300,000/month**; commercial use requires a paid plan and an API key; the data is **CC BY 4.0, so attribution is mandatory** (verified, §9). Attribution goes on screen and in the spreadsheet, and it is a build task, not a nicety.
- **Days beyond the window:** request only the days the forecast covers, return the rest as `null`, and let the plan continue with a labelled gap (§7.1). This is why the free 16-day forecast is sufficient for the PRD's two-year date window.
- **MVP → production:** if monetised, a paid plan and `customer-api.open-meteo.com` + key = config. The only reason to buy a weather plan later is wanting **typical conditions** for far-future dates — a feature, not a fix.

### 3.10 Location type-ahead — geocoding search, cached

- **Forced by:** Q3b (a list with type-ahead, selection only — no free text), and the weather call, which needs coordinates and a timezone.
- **Choice:** Open-Meteo's geocoding endpoint behind our own `/api/locations`, results cached in `places`. The user still selects from a dropdown; nothing is typed as free text into the plan.
- **Rejected:**
  - **A hand-curated destination list** — the PRD lists it as a dependency on you (§8); geocoding removes that dependency and covers every city. This is a **PRD amendment**: §8's "the location list" dependency disappears, and D7's "type-ahead list" is satisfied by search results.
  - **Google Places / Mapbox** — a card, a key, a bill, for the same dropdown.
  - **Browser geolocation** — a different feature.
- **Guardrails:** minimum 2 characters, 250 ms debounce, max 8 results, city/town/village results only, the chosen place's timezone persisted with it.
- **MVP → production:** no change.

### 3.11 Spreadsheet output — `exceljs` (.xlsx)

- **Forced by:** Q4 and the client's word for it ("an Excel file"), plus metric 6: **the labels must survive the file**, so the file needs a second sheet for the disclaimers and attribution — something a CSV cannot carry cleanly.
- **Rejected:**
  - **CSV** — no sheet for labels, breaks on commas in prose, and does not match what was asked. Kept as a 20-line fallback if the library ever breaks.
  - **SheetJS (community)** — capable, but its npm distribution lagged its own CDN release; `exceljs` is MIT and on npm, which is one less supply-chain worry.
  - **A PDF** — the traveler asked for a spreadsheet.
- **Shape:** sheet 1 `Itinerary` (Day, Date, Hotel, Area, Band, Meals, Travel time, Est. cost per person/day USD (accommodation included), Sightseeing, Weather); sheet 2 `Notes` (suggestions are not verified, costs are estimates, nothing is booked, weather attribution).
- **MVP → production:** no change.

### 3.12 Validation at both edges — Zod

- **Forced by:** C4 and the PRD's own metrics: 16 bad submissions refused (metric 4), 100 % of costs labelled (metric 8), no numeric hotel prices (metric 9). None of those can be proven by eye.
- **Two schemas, one source of truth:**
  - **Input:** location id + place, start, end, optional preference — with Q9's bounds encoded.
  - **Output:** the plan, with `hotel.band ∈ {budget, mid, premium}`, `costUSD` a positive number per person per day **with accommodation included and the label saying so** (A21), dates exactly covering the range, and **no numeric price field anywhere**.
- **The label check:** because Q11 lets the model choose the wording, a deterministic post-check runs after the schema check — it looks for the required label tokens ("estimate", "suggestion", a booking disclaimer, **and "weather information is not available" whenever any day has a null weather value**). If a token is missing, the app **prepends a fixed label written in code** rather than failing the user. This is how "assistant chooses the wording" and "100 % of costs are labelled" can both be true; §7.3 says why the alternative fails. The weather token is what makes Q7's gap visible rather than merely absent.
- **Rejected:** trusting the prompt alone; repairing malformed JSON with regex; a separate validation library (Zod is already the natural fit and shares types with the client).
- **MVP → production:** no change.

### 3.13 Dates and timezone — `date-fns` + `Intl`, server re-checks everything

- **Forced by:** Q9 as confirmed — past dates refused, a single-day range allowed, no more than one calendar month from the start, end no later than 31 December of the year after next (A15, A17, A18) — plus A20 (the traveler's local date decides "today") and DST across a month-long range.
- **Choice:** compute bounds on the client for the picker, **re-validate on the server** (never trust the client), and use the place's IANA timezone from geocoding for weather day boundaries.
- **Rejected:** a database-side date library; storing timestamps (there is nothing to store); `Temporal` — correct, but not worth betting the date rules on its runtime support when `date-fns` is boring and already works.
- **MVP → production:** no change.

### 3.14 Rate limiting and abuse — a Postgres counter, plus a model spend cap

- **Forced by:** C2 (no login means the endpoint is public) and the fact that every request spends model money. 100 real users does not mean 100 callers.
- **Choice:** one row per hashed IP per window (hour and day), upserted through a small Postgres function; proposed limits **10 generations/hour, 40/day per IP**, plus a **global daily cap** that protects the monthly model budget.
- **Rejected:**
  - **Upstash / Redis** — a fourth vendor to serve 100 users.
  - **Vercel WAF rate limiting** — a firewall is included on Hobby but its rule budget is not the tool for per-user quotas, and it is not where the money is spent.
  - **In-memory counters** — reset on every cold start; worse than nothing because it looks like protection.
- **Also set:** a **hard spend limit in the model provider's dashboard**. That, not the app, is the real ceiling on abuse.
- **MVP → production:** no change until abuse is real; then the counter moves to a managed limiter without touching the screen.

### 3.15 Secrets — environment variables only, and almost none exist

- **Forced by:** the operating rule that keys never reach the browser.
- **The complete set:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MODEL_API_KEY`, `MODEL_ID`, `MODEL_BASE_URL`, `RATE_LIMIT_SALT`, and (only if monetised) `WEATHER_API_KEY`. **No `NEXT_PUBLIC_*` secret exists, because the browser talks to no third party.**
- **Rejected:** any key in client code, any key in a commit, any key in a URL.
- **MVP → production:** values change, names do not.

### 3.16 Observability — Vercel logs and one error table

- **Forced by:** Q7 shows a generic message, so the operator must have a real reason somewhere. **Hobby keeps only 1 hour of runtime logs** (verified, §9), which is too short to debug a report from yesterday — hence `gen_error`.
- **Rejected:**
  - **Sentry** — genuinely better, but a third vendor and an install for an app with one flow; add it the first week it is missed, not before.
  - **A log drain** — Pro-only and unnecessary.
  - **Vercel Analytics** — 50 k events is plenty, but it measures page views, not the PRD's metrics, which are audits and test runs.
- **MVP → production:** add Sentry (additive) or Pro logs, no code change to the screen.

### 3.17 Testing — `node --test` for units, `@playwright/test` for the one flow

- **Forced by:** the PRD's metrics are testable assertions (16 bad submissions, 20-trip audits, 100 % labelling, the labelled weather gap, the generic message on generation failure), and the operating rules require a test that would fail if the feature were wrong.
- **What gets a unit test:** date bounds, the two Zod schemas, the label post-check, the band/cost mapping, the xlsx row builder.
- **What gets an end-to-end test:** one real trip at 375 px and 1440 px, the bad-submission set from metric 4, the export round trip, a forced weather failure producing a **labelled plan** (not the generic message), and a forced generation failure showing the exact generic string.
- **Why not Vitest:** the repo's `test` script already points the built-in runner at a TypeScript file (`node --test lib/board.test.ts`), so the zero-dependency runner is the natural fit; `@playwright/test` is added because `playwright-core` alone ships no test runner.
- **Rejected:** a component-testing setup for a page with no components worth isolating; manual QA as the primary evidence.
- **MVP → production:** no change.

### 3.18 Analytics — not yet

- **Forced by:** nothing. The PRD's success metrics are manual audits on 20 trips and 5 test users, not traffic counts.
- **Rejected for now:** an analytics SDK and a consent banner on a page with no accounts. Add Vercel Web Analytics (50 k events, free) if you want to see landing-page traffic; it is one line.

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
| Auth | none | none expected | none |
| Storage | none | none expected | none |
| Model | one mini-tier model | a different model ID | **config** (+ re-test prompts) |
| Weather | Open-Meteo free, 16-day forecast; later days labelled unavailable | paid plan + key **if monetised** | **config** |
| Location search | Open-Meteo geocoding + `places` cache | same | none |
| Spreadsheet | `exceljs` | same | none |
| Validation | Zod | same | none |
| Testing | `node --test` + `@playwright/test` | same | none |
| Rate limiting | Postgres counter | managed limiter | **config** (small module) |
| Observability | Vercel logs + `gen_error` | + Sentry | **additive** |
| Analytics | none | Vercel Web Analytics | **config** |

**The rewrites, which are the ones that matter:**

1. **Adding identity and stored plans** (history, "my trips", sharing, "email me my plan"). This needs a users table, a plans table, retention and deletion rules, RLS policies, a list screen, and a new meaning for the download button. Additive in code, but it changes the shape of the product and the PRD's §5. **This is the rewrite §8 is about.**
2. **Moving generation off the request path** (background job + polling). Only if a generation ever exceeds 300 s — with one model call for ≤ 31 days it will not, and the fix is a shorter trip cap, not a queue.
3. **Replacing the location model** (curated destinations instead of geocoded search). Touches the input, the cache schema, the weather mapping and every stored plan.

**Things that look scary but are not rewrites:** the plan upgrade, the model provider, the weather key, adding Sentry, adding analytics. Each is a setting.

**Nothing here needs correcting before the first line of code.** The weather horizon, previously the one open product question, is settled by the revised Q7: it becomes a labelled gap, not a refusal (§7.1).

---

## 5. Free-tier limits, and the exact one that forces you off

All figures verified on 26 Nov 2026 from the pages in §9.

| Service | The real limit | Distance from 300 generations/month | What would force an exit |
|---|---|---|---|
| **Vercel Hobby** | 1 M invocations, 100 GB transfer, 4 CPU-hours, 360 GB-hrs provisioned memory, **300 s max duration**, **1 hour of runtime logs** | Huge. Provisioned memory is the first to move: a 30 s generation on a 1 GB instance is ~0.008 GB-hr, so 360 GB-hrs is roughly **40,000 generations/month** (`UNVERIFIED`: default memory may be 2 GB, which halves it — still ~10× headroom) | Selling access under a free personal tier (Fair Use), or wanting log retention beyond 1 hour |
| **Supabase Free** | 500 MB DB, 5 GB egress, **pauses after 1 week of inactivity**, 2 projects, 1-day logs, no backups | ~10 MB of data, a few hundred KB of egress | **The inactivity pause.** If nobody uses the app for a week, it goes dark until manually restored. Either a daily keep-alive ping, or Pro at $25/mo |
| **Open-Meteo free** | **Non-commercial only**, 10,000 calls/day, 300,000/month, **16-day forecast**, attribution required | ~3,000 calls/month, trivial | **The licence**: the day this is monetised. Then a paid plan + key. The 16-day horizon is handled by the labelled gap (Q7), not by a plan upgrade |
| **Model provider** | No usable free tier; pay-as-you-go | ~300 calls × a few thousand tokens = **a few dollars/month** (`UNVERIFIED`: depends on model and trip length) | Nothing; it is a line item from day one |
| **Vercel bandwidth** | 100 GB/month | A page and a file are ~1–2 MB; 100 users is a few GB | Not reachable at this scale |

**The honest conclusion:** the free stack holds 100 users with a wide margin. The first real exit is **not load** — it is the Supabase inactivity pause (a reliability decision) or the Open-Meteo commercial licence (a business decision). Both are a plan/subscription change, not an architecture change.

---

## 6. Cost at 100 users

| Item | MVP | If monetised |
|---|---|---|
| Vercel | $0 | $20/mo |
| Supabase | $0 | $25/mo |
| Open-Meteo | $0 | paid plan (price on their page; not quoted here) |
| Model | ~$2–5/mo (estimate) | same |
| **Total** | **≈ $2–5/mo** | **≈ $45–50/mo + weather** |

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

### 7.2 Hotel names will be invented

Q8 asks for hotel **names**. The model has no hotel database; some names will be wrong, closed, or non-existent. Nothing in the stack fixes this — it is the price of Q2's "generated knowledge".
**Mitigation in code:** prompt for well-known, long-established hotels only, show the **area and band** as the load-bearing facts, and put "names are suggestions — verify before booking" in the label check's required tokens. **Do not** let a name appear without its band and area beside it.

### 7.3 "Assistant chooses the wording" vs "100% labelled"

Q11 hands the wording to the model; metric 8 requires every cost and place to carry a label. Those are compatible only if the label is **checked after generation** (§3.12) and **written in code when missing**. If you would rather have fixed warnings with model prose around them, that is a smaller, safer product — and it is a PRD edit, not a stack change.

### 7.4 Regenerate destroys the previous plan

Q13 says regenerate replaces the plan and Q4 stores nothing. So the browser holds exactly one plan; regenerating loses it, and the export is the only copy. Nothing to build beyond a one-line warning next to the button, but it must be there — metric 10 checks that the old plan is never restorable.

### 7.5 A public endpoint that spends money

No accounts (Q1) plus a model call per request means the endpoint is a wallet. §3.14's counter and the provider's hard spend limit are the two guards. Neither can be skipped.

### 7.6 One Supabase project, two environments

C7 means dev and prod share a project if both are hosted. The stack avoids that entirely: **local Supabase in Docker for development, the single hosted project for production, migrations as the only bridge.** The second free project stays unused, as you asked.

### 7.7 The month-long JSON

A 31-day plan with prose is roughly 20–40 KB of JSON — well within one model call, within the 300 s function limit, and within the 2 MB response the browser can comfortably handle. No streaming needed; but the UI must show progress after ~1 s or the wait feels broken.

---

## 8. The decision most expensive to reverse

**Building it stateless: no identity, no stored plans.**

Everything else in this document is recoverable in a day or two — a plan upgrade, a model swap, a different weather key, even a new screen. This one is not, because of what it throws away:

- Every plan anyone ever generated is **gone** the moment they close the tab unless they downloaded it. There is no way to recover that data later; it never existed on the server.
- Every future request the client will make — "show my last trip", "share this with my partner", "compare two plans", "email it to me", "which destinations are popular" — needs identity, a plans table, retention and deletion rules, and a screen that lists plans instead of holding one.
- The download button stops being the product and becomes a fallback to a system that does not yet exist.
- The PRD's own §5 ("no stored records") and §3's fear list are built around its absence, so reversing it is a product change, not just code.

At 100 users, adding it later is maybe one to two weeks of work — but the **data can never be backfilled**, and the first six months of usage are lost. If there is any chance the member will want history, the cheap insurance is one `plans` table with an anonymous token in the URL, decided now — not later.

The runner-up was the 16-day weather promise (§7.1). The revised Q7 turns it from an impossible promise into a labelled gap, so it is no longer a risk to reverse. Nothing else in this document is close.

---

## 9. What I verified, and what I did not

Read on 26 November 2026:

- **Open-Meteo API docs** — `forecast_days` 0–16, default 7; `past_days` 0–92; geocoding, historical, climate and seasonal APIs listed; `apikey` "only required to commercial use".
- **Open-Meteo pricing** — free tier is **non-commercial**, 600 calls/min, 5,000/hour, 10,000/day, 300,000/month; commercial plans 1M / 5M / 50M calls per month; "Historical, climate, ensemble, and satellite radiation APIs require the Professional API Plan or higher"; data is **CC BY 4.0**, attribution mandatory.
- **Vercel function duration docs** — Hobby default and maximum **300 s**; Pro 800 s, 1,800 s extended beta.
- **Vercel pricing** — Hobby: 1 M invocations, 100 GB fast data transfer, 4 CPU-hours, 360 GB-hrs provisioned memory, **1 hour runtime logs**, 50 k Web Analytics events; Pro $20/mo.
- **Supabase pricing** — Free: 500 MB DB, 5 GB egress, 1 GB storage, 50 k MAU, unlimited API requests, **paused after 1 week of inactivity**, **2 active projects**, 1-day logs, no backups; Pro $25/mo, never paused, 7-day backups.

`UNVERIFIED` (not read on a vendor page, and should be checked at build time):

- Vercel Hobby's Fair Use terms as they apply to a commercial product — confirm before selling access.
- Default function memory size, so the 360 GB-hrs → generations figure in §5 is an estimate.
- Model provider token costs and the exact current model ID.
- Open-Meteo's paid plan prices (the page lists tiers, not amounts, in the text fetched).
- `exceljs`'s current maintenance state.
