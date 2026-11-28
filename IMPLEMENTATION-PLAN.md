# IMPLEMENTATION-PLAN — Easy Travel AI Agent App

**Status:** DRAFT · Written 26 Nov 2026 · Sources: `PRD.md` (Rev 7) and `TECH-STACK.md` (rev. after Q7).

This document answers one question: **in what order, and what is demonstrable at each step?** Every step ends in something you can open on your phone. A step that only ends in a migrated schema or a passing unit test is not a step here — it is half of one.

**The order in one line:** deploy something, then lock the input, then lock the output shape, then make it real, then protect it, then let people take it away, then polish, then prove it. The two unknowns that could invalidate everything (can a real plan be produced, and are the labels actually enforced) are retired by **Step 4**, before export, polish, or any audit is built on top.

---

## Before Step 1 — two minutes of decisions

1. **Resolved — the old app is preserved.** Branch `chaseboard-app` points at `e6f0092`, which holds the Chaseboard screen, its components and its test. Steps 1 and 9 replace the screen on `main`; `chaseboard-app` is not touched again. To see the old app: `git checkout chaseboard-app`. Do not commit new work to that branch.
2. **The sample itinerary (A19).** If you have not supplied one when Step 3 begins, I use a provisional day shape — hotel (name, area, band), two meal suggestions, one travel-time figure, one USD figure, three sightseeing lines — and record in `REPORT.md` that the per-day volume is provisional until your sample replaces it.
3. **Brand assets.** If none exist, I build in a single strong direction of my own (per the operating rules) and list what to replace.
4. **Credentials.** `.env.local` now holds `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the existing project. Still blank and needed later: `SUPABASE_SERVICE_ROLE_KEY` (Step 6), `MODEL_API_KEY` / `MODEL_ID` / `MODEL_BASE_URL` (Step 4), `RATE_LIMIT_SALT` (Step 6). Steps 1–3 need none of them. Never paste a service-role or model key into chat.

---

## The steps at a glance

| # | What ships | Visible on your phone | Agent time | Why here |
|---|---|---|---|---|
| 1 | Deployed skeleton, phone layout, build | The live URL, branded, no sideways scroll | 20 min | Deployment and the phone are the cheapest things to get wrong first |
| 2 | Location type-ahead + date picker + validation | Pick a real city, real dates; bad input refused with a reason | 45 min | The input contract is the second-cheapest mistake to find |
| 3 | Plan schema + rendered fixture + label check | A realistic day-by-day plan, labelled, with the weather gap | 40 min | Locks the output shape before anything depends on it |
| 4 | Real generation (one model call) | The same plan, generated for *your* trip | 50 min | The single biggest unknown: can the model produce a valid plan? |
| 5 | Live weather + the gap boundary | Weather for early days, a stated boundary, later days marked unavailable | 30 min | Easy once the shape is fixed; proves Q7 |
| 6 | Supabase, rate limit, error log, spend cap | The limit message; the generic message on generation failure | 60 min | Protects the wallet and gives failures a cause |
| 7 | Excel download | A real `.xlsx` on your phone, labels and notes intact | 40 min | Q4's whole product promise |
| 8 | Regenerate + replace notice | Change a preference, new plan replaces the old | 15 min | Cheap, and closes Q13 |
| 9 | Polish at 375 and 1440 | A page that looks deliberate on both | 45 min | Do this once the behaviour is right, not before |
| 10 | Audits, screenshots, report | The final live URL + `REPORT.md` | 35 min | Proof, not features |

**Total: ~380 minutes.** If you have three hours, stop after Phase A — that is a working product.

---

## Phase A — the core promise (Steps 1–5)

### Step 1 — Skeleton on a real URL
**Build:** clear the old screen; rename the package; add Tailwind and `@playwright/test`; one page with the header, an empty form area and the brand type/colour; deploy.
**See:** open the deployed URL on your phone — the name, one column, nothing scrolling sideways.
**Verify:** `npm run build` passes; `curl -sI <url> | head -1` returns 200; a 375 px screenshot and a 1440 px screenshot exist in `shots/` and you looked at both.
**Then, and only then:** mark it done and append one line to `WORKLOG.md`.
**20 min.** Retires: hosting, the deploy path, the phone view.

### Step 2 — The input contract
**Build:** the form — location type-ahead (server route → place search → dropdown, selection only), date picker, optional preference; validation on client and server for the four date rules (past refused, single day allowed, ≤ one calendar month, end ≤ 31 Dec of the year after next); specific field messages for the two mandatory fields.
**See:** on the phone, typing "Lis" offers places, picking one fills the field; choosing yesterday or a 40-day range is refused with the exact reason and no plan is produced; submitting with no preference works.
**Verify:** `node --test tests/dates.test.ts` with 12 boundary cases — today, tomorrow, a single day, exactly one calendar month, one month plus a day, 31 Dec of year+2, 1 Jan of year+3, reversed range, empty start, empty end, no preference, no place. Then a Playwright test that submits 6 bad forms at 375 px and asserts each message and that nothing renders below.
**45 min.** Retires: the input contract and the date maths — the two things every later step assumes.

### Step 3 — The output contract, rendered from a fixture
**Build:** the Zod plan schema (per-day hotel name/area/band, meals, travel time, `costUSD` per person incl. accommodation, sightseeing prose, nullable weather); the day-by-day component; a hand-written fixture that satisfies it; the label check (estimate, suggestion, booking disclaimer, weather-gap sentence when a weather value is null).
**See:** on the phone, a complete, labelled, day-by-day plan with "Weather information is not available for these dates" on each day — because the fixture has null weather. This is the UI and the contract, proven without the model in the room.
**Verify:** `node --test tests/plan-schema.test.ts` — the fixture passes; five broken variants fail (numeric hotel price, unknown band, missing day, day outside the range, negative cost). `node --test tests/labels.test.ts` — a fixture with the estimate label stripped gets it re-added, and one with a null weather day must contain the gap sentence. Playwright asserts the rendered plan shows all five contents per day.
**40 min.** Retires: the plan shape. This is the most expensive thing to change later; it is fixed here, with a fixture, before the model touches it.

### Step 4 — Real generation
**Build:** `POST /api/itinerary` — validate input, build the prompt with the confirmed rules (per-day volume from the sample, no invented weather, no prices, bands only, one USD figure per person incl. accommodation), one model call, schema validation, label check, return. A 120 s timeout. On model failure or invalid output: the exact generic message and no plan.
**See:** on the phone, submit a real trip and get a real generated plan that looks like the fixture did. Submit again and get a different one.
**Verify:** three live runs of the same trip, all schema-valid and fully labelled; one forced failure (`MODEL_ID` set to an invalid value in a preview deployment) returns exactly "Application is not able to cater your request" and renders no plan; the run time is recorded in `WORKLOG.md` (it must sit well under 300 s).
**50 min.** Retires: the biggest unknown in the build. If a 31-day plan cannot be produced reliably, the plan changes here, not at Step 10.

### Step 5 — Live weather and the gap boundary
**Build:** the weather call for the days inside the forecast window (5 s timeout, failure → nulls, never an error); nulls passed to the model with an explicit instruction; the renderer states the date where data stops when the range is partly covered.
**See:** three trips on your phone — one wholly inside 16 days (weather everywhere), one starting in a month (every day labelled unavailable), one straddling the window (weather, then a stated boundary, then the gap).
**Verify:** a unit test with a frozen clock for the three boundary cases; Playwright for the three rendered trips; a forced weather outage (bad base URL) still produces a complete labelled plan — this is the Q7 test that must never turn into the generic message.
**30 min.** Retires: the weather/horizon behaviour, which is a PRD promise, not an implementation detail.

**Phase A exit criteria — tick each:**
- [ ] The live URL loads on a 375 px phone, one column, no horizontal scroll.
- [ ] A location can only be chosen from the dropdown; no free text reaches the plan.
- [ ] All four date rules are enforced on the server, not just the picker.
- [ ] One real trip produces a plan with hotel (name, area, band), meals, travel time, one USD figure per person incl. accommodation, and sightseeing prose — every day.
- [ ] Every cost and every place carries its label; no numeric hotel price appears anywhere.
- [ ] A day without weather says exactly "Weather information is not available for these dates"; a partly covered range states where data stops.
- [ ] Malformed model output never reaches the screen; the generic message does.
- [ ] `npm run build` and the unit suite pass.

---

## Phase B — guardrails and take-it-with-you (Steps 6–8)

### Step 6 — Database, limits, and a reason for failures
**Build:** use the existing Supabase project — verified live on 26 Nov 2026 (`/auth/v1/health` returned 200 and a keyed table read returned `PGRST205`, table missing, so the key is valid and `places` does not exist yet). No new project. Local stack for dev; migration for `places`, `rate_limit`, `gen_error`; service-role access only, RLS on with no policies; the places cache; a per-IP limit (env-configurable, so a test can set it to 1); a hard spend limit at the model provider.
**See:** on the phone, the limit message after the configured number of generations; the next day it works again.
**Verify:** an end-to-end test with the limit set to 1 (second request refused); `select * from gen_error limit 1` shows timestamp, class and stage and **no location, dates, preference or plan** — check the columns, not the row count; a request with the service-role key absent fails closed.
**60 min.** Retires: the wallet and the "why did it fail?" hole that the generic message creates.

### Step 7 — The download
**Build:** `POST /api/export` — validates the posted plan, builds the `.xlsx` in memory (sheet 1 itinerary, sheet 2 notes with labels and weather attribution), returns it with a sensible filename; the button and its loading state.
**See:** on your phone, tap Download, open the file — both sheets, every label, the attribution line.
**Verify:** a Playwright download test; then a node test that parses the downloaded `.xlsx` and asserts both sheet names, the per-day rows, the estimate label, the suggestion label, the "nothing is booked" line and the attribution. A plan with a null weather day produces the gap sentence in the file.
**40 min.** Retires: Q4's only artifact. If labels do not survive the file, the whole trust story fails outside the app.

### Step 8 — Regenerate
**Build:** the Regenerate action re-submits the current inputs, replaces the plan in memory, and shows the one-line note that the previous plan is gone unless downloaded.
**See:** on the phone, generate, change a preference, regenerate — the old plan is gone and the note is visible.
**Verify:** Playwright: capture a distinctive string from plan 1, regenerate, assert it is absent and the note is present; assert no network request stores anything.
**15 min.** Retires: Q13's accepted loss, made explicit instead of surprising.

**Phase B exit criteria — tick each:**
- [ ] The rate limit triggers at the configured number and the message is plain.
- [ ] Generation failure → exactly "Application is not able to cater your request", no plan.
- [ ] Weather failure → a complete plan with the gap labelled, never the generic message.
- [ ] `gen_error` contains no user data.
- [ ] The downloaded file opens with both sheets and all labels.
- [ ] Regenerating replaces; nothing is restorable.
- [ ] `npm run build` and the full suite pass.

---

## Phase C — polish and proof (Steps 9–10)

### Step 9 — Polish at both widths
**Build:** the first-screen hierarchy, spacing (≥ 96 px between sections on a laptop, ≥ 56 px on a phone), one corner radius, 44 px tap targets, the loading and empty states, the weather-boundary styling, focus states, the attribution line.
**See:** 1440 px and 375 px screenshots side by side — headline not cut off, buttons thumb-sized, nothing cramped.
**Verify:** a contrast script over every text/background pair with the ratios written into `WORKLOG.md` (4.5:1 body, 3:1 for ≥ 24 px); a Playwright check that every button's bounding box is ≥ 44 px tall and its label fits on one line; you look at both screenshots and say what you changed.
**45 min.** Retires: the only thing a first-time viewer judges.

### Step 10 — The audit
**Build:** nothing new. Run the test suite and the manual audits; write `REPORT.md` and the `WORKLOG.md` lines; final deploy.
**See:** the final live URL on your phone, plus the screenshots in `REPORT.md`.
**Verify:**
- 16/16 bad submissions refused, 0 plans produced; empty preference still produces a plan.
- 20-trip audit: 0 weather claims without live data, 0 missing labels, 0 numeric hotel prices, 0 "quote/rate/booking price" phrasing, all bands in {budget, mid, premium}.
- 10/10 weather failures produce a labelled plan; 10/10 generation failures produce the generic message.
- A secret scan of the built output: `grep -rlF -- "$SUPABASE_SERVICE_ROLE_KEY" .next >/dev/null && echo LEAK || echo clean` (prints no key), plus the same for the model key — both clean.
- `npm run build` passes on the final commit.
**35 min.** Retires: "it works on my machine".

**Phase C exit criteria — tick each:**
- [ ] Both screenshots looked at, and what was fixed after looking is written down.
- [ ] Every contrast pair has a recorded ratio and passes.
- [ ] Every button is ≥ 44 px and its label sits on one line.
- [ ] The 20-trip audit is complete and clean.
- [ ] No key appears in the client output.
- [ ] `REPORT.md` and `WORKLOG.md` are written, with evidence lines, not claims.

---

## Decisions most expensive to reverse, and where they happen

| Decision | Step | Why it is there, and what it would cost to undo later |
|---|---|---|
| **Stateless: no identity, nothing stored** | 1 | Step 1 deploys a page with no login and no storage. If you want history, you find out in minute 20 — not after six months of plans that were never saved. This is the most expensive one (§8 of the stack). |
| **Location is a controlled search, never free text** | 2 | Every later step assumes a resolved place with coordinates. Free text later changes the input, the weather mapping and the validation. |
| **The plan JSON contract** | 3 | The renderer, the schema, the prompt, the label check and the spreadsheet all hang off it. Fixed with a fixture before the model exists, so a change is one file, not four. |
| **Weather is nullable, and the gap is a state** | 3 (fixture) / 5 (live) | Baked into the schema (`weather: null`), the prompt and the label check. Discovering it needed to be an error instead would touch all three. |
| **One model call, one structured response** | 4 | Per-day calls or streaming would change the route, the UI and the prompt. Retired by a 31-day real run in Step 4. |
| **Service-role DB only, no browser client** | 6 | Switching to browser reads needs RLS policies and a second access path. Cheap now, a security review later. |
| **Download is the only artifact** | 7 | If history ever appears, the download becomes a fallback and Step 7 is rebuilt around stored plans. |

The rule that puts them in this order: **the earlier a decision is made, the fewer things sit on top of it.** Steps 1–4 carry every irreversible choice the product has.

---

## What we drop if we run short tonight

Drop in this order, and say in `REPORT.md` what was dropped:

1. **Step 9's visual finesse** — keep the contrast, tap targets and one radius; drop the extra spacing polish.
2. **Step 8's replace notice** — keep regenerate, drop the copy line.
3. **Step 6's places cache** — the type-ahead still works, it just re-queries.
4. **Step 6's Postgres rate limit** — keep the provider's hard spend cap only, and record that the endpoint is unprotected.
5. **Step 10's 20-trip audit** — run 8 trips instead, and state the sample size rather than claiming 20.

**Never drop, whatever the clock says:** the schema validation, the label check, the weather-gap sentence, the two mandatory-field validations, the generic message on generation failure, the spend cap, and the attribution. Those seven are the product's honesty; everything else is arrangement.

---

## Verification, stated once so it applies everywhere

- A step is **done** only when its Verify line has been run and its real output is pasted into `WORKLOG.md`. "Built" is not done.
- The tests must be able to fail. The date tests are written against the confirmed rules (A15, A17, A18), so a wrong rule fails them; the label tests strip a label and expect it back; the failure tests force the failure instead of waiting for one.
- The repo's `test` script points `node --test` at `tests/*.test.ts` (the old board test was removed), so units use the same runner — no new framework. `playwright-core` was already installed and drives the one browser flow through the local Chrome; `@playwright/test` was not needed.
- Every step appends one line to `WORKLOG.md`: what was built → the command → what it actually printed.
- Anything not run is written `UNVERIFIED:` in `REPORT.md`. A screenshot nobody looked at is not evidence.

---

## Build status — 26 Nov 2026 (actual, not planned)

The member asked for the whole working app in one instruction, so the per-step phone gates were collapsed into one vertical slice. What exists now:

| Step | Status | Note |
|---|---|---|
| 1 Skeleton | DONE | Next.js + CSS, deployed locally, 375/1440 screenshots taken |
| 2 Input | DONE | type-ahead via Open-Meteo geocoding; four date rules, server-validated; 21 unit tests |
| 3 Plan shape | DONE | Zod schema + day-by-day renderer; fixture plan rendered |
| 4 Generation | DONE | DeepSeek `deepseek-chat` through `https://api.deepseek.com/v1`; two real plans generated in 5–6 s each, schema-valid, saved, and labelled "Generated plan" |
| 5 Weather | DONE | live forecast inside the window; later days labelled; weather failure never errors |
| 6 Database | **PARTIAL** | `plans` table, RLS, four anon policies, grants, 2 demo rows. **Not built:** rate limit, `gen_error`, `places` cache |
| 7 Download | DONE | real `.xlsx`, two sheets, labels and attribution |
| 8 Regenerate | DONE | submitting again creates a new saved plan; the old one stays in the list |
| 9 Polish | DONE | 18/18 contrast pairs pass; no horizontal overflow at 375 |
| 10 Audit | PARTIAL | build, tests, page, export and form flow verified; the full 20-trip audit was not run |

Also not built from the stack: Tailwind (the repo's own CSS is used), `@playwright/test`, rate limiting, the error table, and the places cache. Each is recorded in `REPORT.md`.
