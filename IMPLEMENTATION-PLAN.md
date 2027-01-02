# IMPLEMENTATION-PLAN — Easy Travel AI Agent App

**Status:** DRAFT · Written 26 Nov 2026 · Updated 31 Dec 2026 · Sources: `PRD.md` (Rev 21) and `TECH-STACK.md`.

> **Current implementation plan:** the app uses the split Next.js + FastAPI architecture. Continue in [`IMPLEMENTATION-PLAN-WITH-PYTHON.md`](./IMPLEMENTATION-PLAN-WITH-PYTHON.md), which includes the itinerary-routing phase; this document preserves earlier implementation history.

This document answers one question: **in what order, and what is demonstrable at each step?** Every step ends in something you can open on your phone. A step that only ends in a migrated schema or a passing unit test is not a step here — it is half of one.

> **Amendment, 1 Dec 2026 — Phase D, real-time hotels.** The member asked for live Nuitee prices and availability, plus travellers (adults, children with ages), rooms, work/leisure purpose, checkbox preferences and nationality, with no free text. The original Steps 1–10 are **already built**; Phase D adds the new work in dependency order and ends in the same kind of phone-visible state. Decisions: PRD Q16–Q26. Design: `TECH-STACK.md` §3.19. Sandbox credentials are in `.env.local`; the key was exercised on 1 Dec (four endpoints, all 200).

> **Amendment, 2 Dec 2026 — Phase G, daily currency and nightly budget range.** The member asked that the daily estimate follow the currency selection and that a per-night budget range drive a hotel recommendation. Decisions: PRD Q36–Q37. Design: `TECH-STACK.md` §3.8, §3.12 and §3.19. **Built locally 2 Dec.**

> **Amendment, 1 Dec 2026 — Phase F, currency and neutral download buttons.** The member added a hotel-price currency dropdown (INR/USD/CAD/AUD/EUR) and asked that both download buttons start unselected, with the clicked one taking the colour. Phase F is Step 21 and is **built locally**. Decisions: PRD Q34–Q35. Design: `TECH-STACK.md` §3.19.

> **Amendment, 1 Dec 2026 — Phase E, photos and both downloads.** The member added real hotel and room photos with a click-to-expand popup, and a choice of Excel or PDF. Feasibility was verified: `/data/hotel` returned 57 hotel photos and 7 rooms with photos, the rate's `mappedRoomId` matched a room ID, and image URLs returned 200 JPEG. Phase E adds the gallery, the viewer, the PDF route and the two-button download. Decisions: PRD Q27–Q33. Design: `TECH-STACK.md` §3.11 and §3.20. `pdf-lib` is the chosen PDF library and is **not yet run** — Step 18's verify line is what retires that.

> **Amendment, 15 Dec 2026 — Phase I, agentic refinement loop.** The member asked for an agentic loop in the search result/build itinerary: a chatbot-style section in the plan result panel takes natural-language input and refines or changes the plan, including day-to-day activity changes relative to the selected hotel (or a new hotel choice). Decisions: PRD Q49–Q50. Design: `TECH-STACK.md` §3.21. Phase I is Step 29 onward.

> **Amendment, 19 Dec 2026 — Phase J, multi-hotel selection through chat.** The member confirmed designs for the 19 Dec multiple-hotels amendment: chat-discovered offers must appear in the **Hotels** section grouped by place/day with Select & verify, while the chat reply names the found hotels and points to that section; each day row shows its hotel by name (or "not selected yet") and lets the traveller change it among searched offers/selected stays, with persistence and route recomputation; refinements preserve selected hotels, prior offers (merged/deduplicated) and unchanged day assignments. A fresh load/refresh keeps the zero state, but it must not hide offers from a refinement in the active session. Decisions: PRD Q51–Q56. Design: `TECH-STACK.md` §3.23. Phase J is Steps 33–36 (built after Phase I).
> **Amendment, 31 Dec 2026 — Phase K, standalone Google SSO.** The member requested an optional Google login module and selected standalone scope. Add Supabase Auth OAuth with PKCE, a fixed callback route, account/session display, sign-out and a visible entry point; do not gate the planner or change anonymous plan access. Decision: PRD Q58; design: `TECH-STACK.md` §3.6. Live OAuth requires Google/Supabase provider setup and frontend public Supabase configuration.

> **Amendment, 31 Dec 2026 — Phase L, email/password authentication.** Add email/password sign-in to `/login` and registration at `/register` through Supabase Auth. Passwords must remain under Supabase Auth's managed password hashing; do not add a password table or store reversibly encrypted passwords. Preserve standalone scope and the planner's current anonymous access. Decision: PRD Q59.

> **Amendment, 31 Dec 2026 — Phase M, post-login planner account control.** The member confirmed Google sign-in now succeeds and requested a return to the planner after authentication, with a signed-in account indicator and sign-out action in the planner header. Show the provider profile name when available, otherwise email. Implement the same navigation and header state for email/password sign-in; preserve optional auth and anonymous trip access. Decision: PRD Q60; design: `TECH-STACK.md` §3.6.

> **Amendment, 31 Dec 2026 — Phase N, registration profile details.** Add the requested first, middle and last name, gender, date-of-birth and address fields to `/register`; only first and last names are required. Gender choices are Male, Female and Other. Save details to Supabase Auth user metadata. Decision: PRD Q61; design: `TECH-STACK.md` §3.6. Phase O later adds a private profile row for every Auth user.

> **Amendment, 31 Dec 2026 — Phase O, private profile rows for all Auth users.** The member approved an app-queryable `public.profiles` table for email and Google accounts. Add an Auth-user insert trigger, backfill existing users and enforce per-user RLS. Keep plans anonymous and do not expose profile data to anon. The migration is prepared in the repository; the existing Supabase project has not been modified. Decision: PRD Q62; design: `TECH-STACK.md` §§3.5–3.6.

**The order in one line:** deploy something, then lock the input, then lock the output shape, then make it real, then protect it, then let people take it away, then polish, then prove it. The two unknowns that could invalidate everything (can a real plan be produced, and are the labels actually enforced) are retired by **Step 4**, before export, polish, or any audit is built on top.

---

## Before Step 1 — two minutes of decisions

1. **Resolved — the old app is preserved.** Branch `chaseboard-app` points at `e6f0092`, which holds the Chaseboard screen, its components and its test. Steps 1 and 9 replace the screen on `main`; `chaseboard-app` is not touched again. To see the old app: `git checkout chaseboard-app`. Do not commit new work to that branch.
2. **The sample itinerary (A19).** If you have not supplied one when Step 3 begins, use a provisional day shape — two meal suggestions, one travel-time figure, one non-hotel USD estimate, three sightseeing lines (the hotel is now trip-level, PRD Q20) — and record in `REPORT.md` that the per-day volume is provisional until your sample replaces it.
3. **Brand assets.** If none exist, I build in a single strong direction of my own (per the operating rules) and list what to replace.
4. **Credentials.** `.env.local` holds `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `MODEL_API_KEY` / `MODEL_ID` / `MODEL_BASE_URL` (set and verified 1 Dec) and now **`HOTEL_API_KEY`** (the supplied `sand_` key) with `HOTEL_API_BASE_URL=https://api.liteapi.travel/v3.0`. Still blank and needed only for the planned guardrails: `SUPABASE_SERVICE_ROLE_KEY`, `RATE_LIMIT_SALT`. Never paste a service-role, model or hotel key into chat; the file is git-ignored.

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

**Total: ~380 minutes** for Steps 1–10, plus Phases D–J (Steps 11–36) and optional-auth Phases K–O (Steps 37–41). If you have three hours, stop after Phase A — that is a working product; later phases add hotels, photos and exports, currency and budget controls, booking, refinements, multi-hotel stays and optional standalone authentication.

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
**Build:** the Zod plan schema (per-day hotel name/area/band, meals, travel time, `costUSD` per person incl. accommodation, sightseeing prose, nullable weather); the day-by-day component; a hand-written fixture that satisfies it; the label check (estimate, suggestion, booking disclaimer, weather-gap sentence when a weather value is null). **Historical:** the hotel/cost part is superseded by Step 15 (PRD Q20, Q25); keep the meals, travel time, sightseeing, weather and label mechanics.
**See:** on the phone, a complete, labelled, day-by-day plan with "Weather information is not available for these dates" on each day — because the fixture has null weather. This is the UI and the contract, proven without the model in the room.
**Verify:** `node --test tests/plan-schema.test.ts` — the fixture passes; five broken variants fail (numeric hotel price, unknown band, missing day, day outside the range, negative cost). `node --test tests/labels.test.ts` — a fixture with the estimate label stripped gets it re-added, and one with a null weather day must contain the gap sentence. Playwright asserts the rendered plan shows all five contents per day.
**40 min.** Retires: the plan shape. This is the most expensive thing to change later; it is fixed here, with a fixture, before the model touches it.

### Step 4 — Real generation
**Build:** `POST /api/itinerary` — validate input, build the prompt with the confirmed rules (per-day volume from the sample, no invented weather, no prices, bands only, one USD figure per person incl. accommodation), one model call, schema validation, label check, return. A 120 s timeout. On model failure or invalid output: the exact generic message and no plan. **Historical:** the hotel/price rules are superseded by Step 15 (the model now emits neither hotel nor accommodation cost).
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
- [ ] One real trip produces a plan with hotel (name, area, band), meals, travel time, one USD figure per person incl. accommodation, and sightseeing prose — every day. *(Historical shape; Step 15 replaces the hotel and cost parts.)*
- [ ] Every cost and every place carries its label; no numeric hotel price appears anywhere. *(Historical: Phase D deliberately shows a numeric live hotel price, labelled; the "no invented price" rule still holds.)*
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
- 20-trip audit: 0 weather claims without live data, 0 missing labels, 0 numeric hotel prices, 0 "quote/rate/booking price" phrasing, all bands in {budget, mid, premium}. *(Hotel/band part superseded by Phase D; run metrics 12–16 instead.)*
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

## Phase D — real-time hotels (added 1 Dec 2026)

**Order in one line:** lock the new form first, then destination, then live hotels, then selection and prebook, then the plan and export, then audits and deploy. Each step's "See" line is the phone gate; do not start the next step until it is read.

### Step 11 — Form contract v2, with no hotel calls yet (~60 min)

**Build:** adults (1–9), children count then one age picker per child (0–17), rooms (1–5), purpose (Leisure/Work), interests (eight checkboxes) and pace (one of three), nationality selector defaulting to India. Remove the preference textarea completely. Add the occupancy auto-split and the summary line. Extend client and server validation with the cross-field rules (room/guest limits, every child has an age, checkout = end + 1). Extend date tests for the checkout rule. **No Nuitee call in this step.**

**See:** on the phone, fill the form for 2 adults + 1 child aged 8 in 2 rooms; the summary reads "Room 1: 2 adults + 1 child (8); Room 2: 2 adults" (distribution may differ but is shown). Submitting with no interests is accepted; 6 rooms, 10 guests, or a child with no age is refused with a specific message and nothing is generated.

**Verify:** `npm test` — occupancy 16/16, child-age 0/17/18 boundaries, rooms/guests limits, checkout rule; Playwright at 375 px submits the bad set and asserts each message and that no plan appears. `grep -r "textarea" components/` returns nothing.

**Retires:** the input contract that every hotel call depends on.

### Step 12 — Destination via Nuitee places, weather still works (~35 min)

**Build:** point `/api/locations` at Nuitee `/data/places?textQuery=…&type=locality`; cache in `place_cache` (or an in-process cache until the table lands); store `placeId` with the selection; geocode the selected name + address with Open-Meteo for weather coordinates/timezone (A26). Keep the Open-Meteo geocoder as the fallback when Nuitee places fails.

**See:** on the phone, typing "Lon" offers London places from Nuitee; selecting one fills the field; the weather still appears in the plan. With `HOTEL_API_KEY` temporarily invalid, the dropdown still works through the fallback and the hotel section later says why.

**Verify:** `curl "/api/locations?q=Paris"` → 8 or fewer results with `placeId`; a unit test for the fallback path; one bad-key run (server log only) showing the fallback, not a crash.

**Retires:** the destination → `placeId` bridge, which the whole hotel flow needs.

### Step 13 — Live hotel list (~70 min)

**Build:** `POST /api/hotels/search` — validate occupancy/nationality, call `/hotels/rates` (`placeId`, USD, `maxRatesPerHotel=1`, `roomMapping=true`, `limit≈20`), merge content with `/data/hotels?hotelIds=…`, rank by purpose, return up to 10 offers. UI: hotel section below the itinerary with photo, name, stars, rating, address, stay total, per-night average, taxes line, "searched at" time, the sandbox note, loading state, empty state, error state, disabled button while searching. A hotel failure must leave the plan untouched.

**See:** on the phone, generate a plan for Paris in January, then see up to 10 real hotel cards with photos and USD totals; pull the network or use a bad key and see "Hotels unavailable — the plan is still here", not a dead page.

**Verify:** one sandbox run recorded in `WORKLOG.md` with hotel count, cheapest total and the occupancy sent; a unit test on the merge (rates has no content — §9 of the stack) and ranking; a Playwright run with a mocked rates response for the three states; a check that no card field is derived that Nuitee did not return.

**Retires:** the biggest unknown — whether real inventory and prices appear for the trips this app sells.

### Step 14 — Selection, Prebook, and persistence (~60 min)

**Build:** select a card; the `verifyHotel` server action with the `offerId`; show "Price verified at HH:MM" and the final price; if `priceDifferencePercent` is non-zero, show the old and new price and a plain sentence; if prebook fails, return the card to "not verified" with "Search again". Save the party, preferences, nationality and the chosen hotel snapshot on the plan (additive Supabase migration listed in the stack §3.5); the plan list and refresh show the same selection. *(Superseded 10 Dec 2026 by Q44: after the prebook, the booking flow starts immediately — pay with the own gateway, then the booking form, then the hotel API's `/rates/book`.)*

**See:** on the phone, choose a hotel, verify; the price and the verified time stay after a refresh. Force a price-change response (mock) and see both prices, not a silent swap.

**Verify:** migration applied and existing 13 rows read fine; 10 prebook runs with the sandbox, each returning a price or a handled failure; a Playwright run for the change note and for prebook failure; `select` on `plans` shows no guest name/email/phone/document columns.

**Retires:** "the price was verified", which is the only hotel claim stronger than "live search". (Superseded 10 Dec by Q44: selection now also starts the booking flow.)

### Step 15 — Plan v2 and the spreadsheet (~60 min)

**Build:** prompt v2 — structured interests/pace/purpose, no hotel naming, pricing or availability; plan schema v2 with **no hotel field**; daily `costUSD` relabelled as estimated non-hotel spend per person; renderer shows the selected hotel once at the top (or "no hotel selected yet") and the new cost label; **Excel** export v2 with the hotel block on sheet 1 and updated Notes (the PDF route is Phase E); the exact weather-gap sentence stays.

**See:** on the phone, a full plan with the selected hotel, daily non-hotel estimates, live weather where available, and an `.xlsx` that opens with both sheets and every label.

**Verify:** schema tests fail a plan containing a hotel field or an accommodation-inclusive cost label; the label check adds the fixed hotel and estimate labels; the downloaded file parses with the hotel total and Notes lines present; three live generations show no hotel name from the model.

**Retires:** the model's last remaining involvement with hotels, and the old money label that would double-count.

### Step 16 — Audit, deploy, report (~40 min)

**Build:** nothing new. Run the PRD metrics 12–16, take 375 px and 1440 px screenshots of the form, plan, hotel list and verified state, deploy, and write `REPORT.md` + `WORKLOG.md` lines with real output.

**See:** the live URL on your phone with the same flows, including the sandbox note.

**Verify:** occupancy fidelity 16/16; hotel fields traceable to a Nuitee response in 10/10; prebook/price-change/failure 10/10; 0 guest PII columns; secret scan of `.next` for `HOTEL_API_KEY` value prints `clean`; `npm test` and `npm run build` pass; deployed URL fetched with `curl -sI` → 200; one deployed hotel search and one prebook recorded.

**Retires:** "the sandbox works on my machine".

**Phase D exit criteria — tick each:**
- [ ] The form has no textarea and no free-text preference; every preference value comes from the fixed set.
- [ ] The occupancy summary equals the array actually sent to Nuitee, for 16/16 parties.
- [ ] Up to 10 live sandbox hotels render with photo, rating, total and per-night average; the sandbox note is visible.
- [ ] A hotel failure leaves the plan readable and labelled.
- [ ] Selection + Prebook shows a verified price and time; a price change is shown, never hidden.
- [ ] The saved plan still shows the selected hotel after refresh.
- [ ] Until 10 Dec 2026: no booking, payment or guest PII exists in the UI or the schema. *(Superseded 10 Dec by Q44: booking and guest PII are in scope for the booking form and the bookings table.)*
- [ ] The model never names or prices a hotel; the daily figure is labelled excluding hotel.
- [ ] `npm test`, `npm run build`, the deployed URL and the secret scan all pass with pasted output.

---

## Phase E — photos and both downloads (added 1 Dec 2026)

**Order in one line:** prove the photo source and the viewer, then prove the PDF bytes, then ship the two buttons, then audit and deploy. The gallery and the PDF are independent; but the download UI ships only after both files open.

### Step 17 — Photo gallery and viewer (~60 min)

**Build:** `GET /api/hotels/photos?hotelId=…` — call Nuitee `/data/hotel` once, validate every URL's host (HTTPS on a public host; local and private hosts refused), cap at **12 hotel photos**, return room photo groups keyed by room ID, cache 5 minutes. UI: "View photos" on each hotel card; a grid of fixed-aspect thumbnails with `width`/`height`, `loading="lazy"`, `decoding="async"`, supplier captions as alt text (fallback "Hotel photo"); for the selected offer, a room strip using its `mappedRoomId` (up to **4** photos). A native `<dialog>` viewer with caption, "3 of 12", previous/next, close, `Esc`, arrow keys, focus trap and focus return, background scroll lock, controls ≥ 44 px at 375 px. Labelled fallbacks: "More photos are unavailable right now" (details failed), "Room photos unavailable" (no room photos), a neutral tile on image error. Credit "Photos: Nuitee". No rehosting, no download button.

**See:** on the phone, open a real Paris hotel, browse its hotel photos, select an offer and see the room photos that actually belong to that room, tap one to enlarge, move next/previous, close, and confirm focus and scroll behave. A room with no photos shows the room fallback without hiding the hotel gallery.

**Verify:** `curl "/api/hotels/photos?hotelId=lp1beec"` → 200 with ≤12 hotel photos and a room group for the mapped ID; unit tests for the URL policy, the 12/4 caps, the caption fallback and the mapped-room lookup; a recorded live smoke (`scripts/hotel-smoke.mjs`) prints photo counts; Playwright at 375 px opens the dialog, checks `Esc`, arrows, focus return, `body` scroll lock, alt text and 44 px boxes; one screenshot of the gallery and one of the dialog looked at.

**Retires:** the photo source, the offer→room mapping and the popup contract.

### Step 18 — The PDF document route (~60 min)

**Build:** add `pdf-lib`; create one shared plan formatter that both exports use for days, labels, hotel facts and Notes. `GET /api/export/:id?format=pdf` — load the saved plan, draw A4 portrait (595×842 pt), product colours on the cover and section headers, trip summary, selected-hotel block, one embedded `main_photo` (5 s timeout, capped dimensions), then every day's meals, travel time, non-hotel estimate, sightseeing and weather (including the gap sentence), and a repeated footer with the estimate/live-price labels, "nothing is booked", the sandbox note when applicable, photo credit and page number. On image failure, draw a labelled "Hotel photo unavailable" box and continue. **No offer ID, prebook ID, hotel URL or booking link anywhere.**

**See:** generate a PDF for a real trip, open it, and read every page on the phone and on a laptop — the photo (or placeholder), all days, all labels, the footer and the page numbers.

**Verify:** `npm run build`; a node test calls the builder with a fixture and asserts page count, day count, label strings and placeholder behaviour; `curl '/api/export/<id>?format=pdf'` → 200 with `content-type: application/pdf`; `file` → `PDF document`; open the file and read every page; a forced bad image URL still returns a PDF with the placeholder; `pdftotext` (or the formatter's output) shows no `offerId`/`prebookId` value; record generation time in `WORKLOG.md`.

**Retires:** PDF feasibility — the one item marked `UNVERIFIED` in the stack.

### Step 19 — Two download buttons and the Excel update (~30 min)

**Build:** replace the single Download button with **"Download Excel"** and **"Download PDF"** sharing one loading/error pattern; wire `/api/export/:id?format=xlsx` and `?format=pdf`; set sensible filenames from the destination and dates. The Excel route gains the selected hotel's public details (name, address, stars, rating, room summary, total, per-night average, verified time) and keeps its text-only layout; both documents use the same labels and the same "no IDs or links" rule.

**See:** on the phone, download both from the same plan; open the `.xlsx` (two sheets, hotel row, notes) and the `.pdf` (photo, all days, labels); a failed format shows a specific message and the other still works.

**Verify:** Playwright downloads both and saves them; a node test parses the `.xlsx` (sheet names, hotel row, labels) and the `.pdf` (`file`, page count, text extraction); screen vs file day counts match 10/10; grep both generated files for the offer ID and the hotel URL → 0 matches; one deliberate PDF failure (bad image) still yields a file.

**Retires:** "the traveller can take it away in the format they want".

### Step 20 — Photo and download audit, deploy, report (~40 min)

**Build:** nothing new. Run PRD metrics 17–20; take 375 px and 1440 px screenshots of the gallery, the viewer, the two buttons and the opened PDF; deploy; write `REPORT.md` and `WORKLOG.md` with real output.

**See:** the live URL on your phone with the gallery, popup, both downloads and the sandbox note.

**Verify:** 10-gallery audit (all photos from Nuitee, room photos match `mappedRoomId`, 0 invented URLs); 10/10 dialog keyboard/focus checks; 10/10 both files valid and labelled; 0 offer/prebook IDs or booking links; 0 rehosting endpoints; `npm test`, `npm run build`, secret scan clean; deployed URL `curl -sI` → 200; one deployed gallery and one deployed PDF opened.

**Retires:** "photos and the PDF work on my machine".

**Phase E exit criteria — tick each:**
- [ ] Every hotel card shows its Nuitee main photo; no broken-image icon appears on a failure.
- [ ] The gallery loads at most 12 hotel photos and 4 room photos; room photos match the selected offer's `mappedRoomId`.
- [ ] The popup opens by click and keyboard, closes with `Esc`, moves with arrows, returns focus and locks background scroll, at 375 px and 1440 px.
- [ ] Every photo has non-empty alt text; supplier captions are used where present.
- [ ] The PDF opens at A4 portrait with the selected hotel photo or the labelled placeholder, every day, every label and page numbers.
- [ ] The Excel opens with both sheets, the hotel's public details and no embedded photo.
- [ ] Both buttons work from the same plan; a failure in one does not break the other.
- [ ] Neither file contains an offer ID, prebook ID, hotel URL or booking link.
- [ ] `npm test`, `npm run build`, the deployed URL and the secret scan all pass with pasted output.


---

## Phase F — currency choice and neutral download buttons (added 1 Dec 2026)

### Step 21 — Five hotel-price currencies and unselected download buttons (~40 min)

**Build:** add a currency enum (`USD`, `INR`, `CAD`, `AUD`, `EUR`), the `plans.currency` column, and the form dropdown. Send the chosen currency to Nuitee rates and require the same currency back from prebook; refuse conversion. Format hotel money on screen with the currency symbol plus ISO code, and use ISO codes in Excel/PDF because the standard PDF font has no ₹ glyph. Keep the daily non-hotel estimate in USD and label it USD. Replace the filled Excel download button with a client component where both buttons start outlined; clicking one gives only that button the brand colour.

**See:** generate a plan with INR chosen; every hotel card, the verified price, the Excel and the PDF show INR; switch to USD and see USD; the two download buttons look identical on load, and clicking Excel colours only Excel.

**Verify:** sandbox rates and prebook for INR/CAD/AUD/EUR (done: INR 104,392.89, CAD 1,598.86, AUD 1,688.11, EUR 1,026.46; INR prebook 104,392.89); `npm test` currency cases; Playwright INR flow (prices `₹91,439`); browser button check (`btn btn-ghost` before, `btn btn-selected` after); file labels carry the intended ISO code; no conversion path exists.

**Retires:** the "USD only" assumption and the pre-highlighted Excel button.

**Phase F exit criteria — tick each:**
- [x] The form offers INR, USD, CAD, AUD and EUR.
- [x] The chosen currency is saved on the plan and sent to rates/prebook.
- [x] A prebook in another currency is refused rather than converted.
- [x] Screen shows the symbol and ISO code; files show the ISO code.
- [x] Daily non-hotel estimates remain explicitly USD.
- [x] Both download buttons are outlined on load; only the clicked one fills with the brand colour.


---

## Phase G — daily currency and nightly budget range (added 2 Dec 2026)

**Order:** make the generated daily figure use the plan currency first, then add the budget fields, filtering and badge. Neither step changes the saved plans of the previous phases beyond one additive migration.

### Step 22 — Daily estimate in the chosen currency (~30 min)

**Build:** rename the plan's `costUSD` to `cost` (schema, prompt, renderer, Excel, PDF); pass the currency ISO code into the prompt; tell the model to estimate meals and local transport in that currency, with no conversion. Label the day figure with the currency symbol and ISO code on screen, and with the ISO code in both files. Keep the "excluding hotel" and "estimate" labels. Existing USD rows keep `cost` values and read as USD.

**See:** generate an INR plan and an EUR plan; every day shows the amount in ₹/€ with INR/EUR beside it, and the PDF/Excel carry the ISO code. No daily figure says USD on a non-USD plan.

**Verify:** unit tests on the schema accept `cost` and reject <= 0; a fixture plan in INR renders three different labels from a USD plan; Playwright INR run; open the PDF and read a day line; Excel header/notes name the plan currency; model output is checked for the currency code in the prompt.

**Retires:** the USD-only daily estimate and the mixed-currency page.

### Step 23 — Nightly budget range and best-value badge (~60 min)

**Build:** add nullable `budget_min`/`budget_max` columns and input fields (numeric, optional, chosen currency, per all rooms per night; validate 0 ≤ min ≤ max, max > 0). Save them with the plan. In the hotel section, filter to the range: hide out-of-range offers, show "N offers outside your range" and a view-only "Show all offers" that does not change the saved range or badge. Badge one in-range hotel "Best value in your range" using rating ÷ per-night, tie higher rating then lower total, no ratings → cheapest. If none match, show "No hotels inside your range" plus nearest above/below and no badge. The badge never auto-selects.

**See:** on the phone, set a range around the middle-priced offers; only those cards remain, one carries the badge, and the hidden count is accurate. Widen the view with "Show all offers" and confirm the badge and saved range do not change. Set a range with no match and see the nearest-offer state.

**Verify:** 16 unit cases (blank, min only, max only, both, min > max, max = 0, no match, one match, tied ratings, no ratings) on the filter and badge; Playwright runs for filter, show-all, and no-match; a saved plan keeps `budget_min/max` after refresh; no extra Nuitee call when only the range/view changes; the recommendation is not auto-prebooked.

**Retires:** the unbounded hotel list and the undefined "recommendation".

**Phase G exit criteria — tick each:**
- [x] Daily estimates use the plan currency with symbol + ISO code; files use the ISO code.
- [x] No conversion code or FX dependency exists.
- [x] Optional min/max fields validate and save; blank means any price.
- [x] Out-of-range offers are hidden with an accurate count; "Show all offers" is view-only.
- [x] Exactly one in-range hotel is badged by the deterministic rating ÷ price rule; none is auto-selected.
- [x] No match shows nearest offers and no badge.
- [x] Tests, build and the local flows pass with pasted output.

---

## Phase H — booking and payment via our own gateway (added 10 Dec 2026)

**Order:** lock the booking data model first, then the prebook-continues step, then the payment step, then the booking form, then the book call, then the audits, then the email-send step for the chosen download (Q45). Each step's "See" line is the phone gate.

### Step 24 — bookings table and schema (additive)

**Build:** add a `bookings` table (prebookId, bookingId, status, checkin, checkout, currency, price, createdAt, updatedAt, the traveller's guest details: firstName, lastName, email and phone for the holder; firstName, lastName and email for each room's guest entry; occupancyNumber per room). Guest details are collected only in the booking form. Booking ID and confirmation code may appear in the Excel/PDF (Q32 amended).

**See:** existing plan rows read unchanged.

**Verify:** migration applied; existing plans read fine; the schema rejects missing holder/guest fields.

### Step 25 — Booking flow after prebook (UI + endpoints)

**Build:** after the selected offer is prebooked (verify + hold), the UI continues immediately: a payment step using the own gateway (Stripe; sandbox = test card `4242…`, any CVV, future expiry), then a booking form (holder + one guest entry per room, the same traveller details), then a backend proxy of the hotel API's `POST /rates/book` (base `https://book.liteapi.travel/v3.0`, `X-API-Key` header, body `{prebookId, holder, guests, payment: {method: "CREDIT_CARD", billingInfo: {…}}}`) with validation of prebookId, holder, guests and payment. Store the booking in the `bookings` table. Cancellation or an incomplete booking form saves nothing. Stripe test-mode keys: the secret key is supplied (redacted, `backend/.env` as `STRIPE_SECRET_KEY`); the publishable key is still open (public by design, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`). Implementation note 12 Dec 2026: the sandbox key rejects `CREDIT_CARD` (4003); sandbox bookings use `ACC_CREDIT_CARD` (verified CONFIRMED). Live `CREDIT_CARD` + `billingInfo` is UNVERIFIED.

**See:** on the phone, choose a hotel, verify, pay with the test card, fill the booking form, see the booking confirmation (bookingId, dates, price) and a confirmation email.

**Verify:** Playwright for pay-cancel (0 bookings), missing guest field (0 bookings), and a full sandbox booking (1 booking); unit tests on the guest/payment validation; secret scan clean.

### Step 26 — Booking audits and docs (additive)

**Build:** update PRD (Q44), TECH-STACK (§3.19 4b, §3.5 bookings table, §3.15 Stripe keys) and this plan; update the hotel section sandbox note; record Stripe keys as an open supply.

### Step 27 — Send the chosen download to the user's email (~40 min)

**Build:** after a download finishes, the plan screen offers "Send to my email"; the backend asks for the email (simple format check), then sends the same file bytes to that address via the Composio Gmail connector (API key `COMPOSIO_API_KEY` in `backend/.env`). The emailed copy carries the same content as the downloaded file (Q32 still applies). A failed send shows a specific error and changes nothing.

**See:** on the phone, download, choose "Send to my email", enter an email, see the sent file confirmation.

**Verify:** unit tests on the email format check and the Composio call (mock); Playwright for missing/invalid email (0 sends) and a full run (1 send); secret scan clean.

**Retires:** nothing.

---

## Phase I — Agentic refinement loop (added 15 Dec 2026)

**Order:** transcript storage first (additive), then the refine endpoint, then the chat UI, then audits. Each step's "See" line is the phone gate.

**Implementation status:** completed locally on 18 Dec (route item 9; Steps 29–32; verified through the BFF and unit tests).

### Step 29 — chat transcript column (additive)

**Build:** add an additive `chat` column to the `plans` table: an array of `{role: "user" | "assistant", text: string, planId?: string}`. Existing rows read unchanged.

**See:** existing plan rows read unchanged.

**Verify:** migration applied; existing plans read fine.

### Step 30 — refine endpoint (additive)

**Build:** `POST /api/v1/plans/{plan_id}/refine` with `{plan_id, message, overrides?}`. Validate the message (non-empty, at most 500 characters) and the overrides (same input contract as the form: start/end date rules, pace, interests, currency; the destination stays locked). Load the plan row, merge the overrides with the stored inputs, run the existing agent loop with the message as the refinement instruction, validate the returned plan (Plan schema + label check), re-run the route pass if a hotel is selected (routes use the hotel's coordinates), and save the refined plan as a **new version** (new plan id). An unparseable or unknown request returns a clear message and changes nothing.

**See:** on the phone, open a plan, send "make day 2 more relaxed" in the chat, the plan switches to a new version; the previous version is still in the saved list.

**Verify:** unit tests on message validation and override merge; a real run producing a valid new version.

> **Extended by Phase J (Steps 33–36):** the stored context also includes selected hotels, existing offers and day assignments; previous offers are merged/preserved, and a refinement that searches another place surfaces offers in Hotels plus a chat summary.

### Step 31 — chat UI (additive)

**Build:** in the plan result area, a collapsible chat panel and a fixed chat bar. The message input refuses empty and longer than 500 characters. Each message is sent to the refine endpoint; the transcript is stored with the plan (Step 29 field). The plan view switches to the new version's plan id when the refinement succeeds.

**See:** on the phone, the chat is reachable from the plan panel at 375 px; the plan updates to the refined version.

> **Extended by Phase J (Steps 33–36):** after a refinement finds hotels for another place, the chat summary names them and the Hotels section shows them ready to select; day rows show/edit their hotel.

### Step 32 — audits (additive)

**Build:** Playwright for a chat message ("make day 2 more relaxed") -> new plan version, previous version still in the list; an unknown request changes nothing; with a hotel selected the routes are recomputed from the hotel coordinates.

---

## Phase J — multi-hotel selection through chat (added 19 Dec 2026)

**Order:** backend preservation/context + day-hotel endpoint first, then surface offers in Hotels + chat summary, then the per-day picker and route recompute, then audits. Each step's "See" line is the phone gate. Existing zero-state on load/refresh remains.

### Step 33 — refine preservation, hotel context and day-hotel endpoint

**Build:** update `refine.py` and `agent.py`:
- `build_refinement_context` includes the current selected hotels (`hotels`/`hotel`), the searched offers from `hotel_offers` (name/place/ids), and each day's `hotelId` assignment, in addition to the existing day summary.
- A refinement merges the new run's `hotel_offers` with the stored `hotel_offers` (dedupe by `offerId` and `hotelId`) instead of replacing them; it preserves the stored selected `hotels`/legacy `hotel` and carries forward an unchanged day's `hotelId` when the model omits it; validation runs before persisting/updating and does not leave an orphan version on failure.
- Normalize hotel identity everywhere (`app/hotels.py`, `apply_routes.py`, `routing.py`, refine/select paths): a single resolver maps both `offerId` and `hotelId`; `hotel_ids` collects both; the route map keys both aliases; the agent `search_hotels` public result includes both IDs or a documented canonical alias so `day.hotelId` resolves.
- Add `POST /api/v1/plans/{id}/day-hotel` body `{date, hotelId?}`: validate date exists in `plan.days`, resolve `hotelId` against selected `hotels` or `hotel_offers` (or null to clear); update `plan.days[].hotelId`; persist; recompute routes via `apply_hotel_routes`; return the updated row. A route failure keeps the assignment and marks routes unavailable; unknown date/hotel returns 400 and changes nothing.

**See:** a plan with a second-place refinement keeps its previously found offers and selected hotel; a `curl` to day-hotel changes day 2's hotel and the saved row's `hotelId`/route points reflect it.

**Verify:** backend tests for refine merge/preservation (including a follow-up refine that makes no hotel search), both-ID validation and route anchoring with distinct real-shaped `offerId`/`hotelId`, and day-hotel 200/400/route-failure paths; existing `test_refine_endpoint.py` updated with offers/hotels/day assignments.

### Step 34 — show chat-discovered offers in Hotels and name them in chat

**Build:**
- `HotelSection` seeds and renders `row.hotel_offers` after a plan generation or refinement in the active session, grouped by searched place/day (each card keeps photo, stars, rating, address, total, per-night, taxes and **Select & verify**). Selecting calls `POST /plans/{id}/hotel` and adds to `hotels` without dropping existing selected stays. Fresh app URL load/refresh still starts with cleared offers (zero state); the row returned by refinement must not be hidden by that reset.
- `PlanChat`/`PlanView` show the assistant summary naming hotels found for an additional place (names, place, price/count) and pointing to the Hotels section; anchor/link scrolls to `#hotels`.
- `PlanView` resolves `day.hotelId` against selected hotels and searched offers (both IDs) to show the offer name; show "Not selected yet" when the referenced offer is not selected.

**See:** on a plan for Siliguri, chat "plan day 2 and day 3 in Digha, help me choose a hotel" finds Digha offers; the chat reply names them; the Hotels section shows the Digha offers with **Select & verify**; selecting one adds it to the selected stays; a day referencing it shows its name, not "the assigned hotel".

**Verify:** Playwright at 375/1440: chat request for Digha shows the second-place offers; no "the assigned hotel" placeholder for a resolved offer; selecting the offer calls the verify endpoint and updates `hotels`; refresh returns to zero state with no offers. Frontend unit/typecheck/build pass.

### Step 35 — manual per-day hotel picker and route recompute

**Build:** in each day row, show the current hotel (name or "Not selected yet"/"No hotel assigned") and a picker over selected stays + searched offers (+ clear). Changing calls `POST /api/v1/plans/{id}/day-hotel`, replaces the displayed plan row with the returned row (preserving selected state and scroll), and shows the recomputed route/unavailable state. The picker is disabled while saving and has a labelled error if the call fails. 44 px targets at 375 px.

**See:** on a plan with two selected hotels, change day 3's hotel in the day picker; the day label changes, the row persists after selecting the refined plan again from Earlier plans, and the route uses the newly assigned hotel; clear the day and it shows "No hotel assigned".

**Verify:** Playwright day-picker flow with real-shaped offer IDs; backend test that day-hotel recomputes route with mapped hotel coordinates; `npm test`, `npm run typecheck`, `npm run build` pass; 375 px no horizontal overflow.

### Step 36 — multi-hotel audits

**Build/audit:**
- Playwright end-to-end: existing Siliguri plan -> chat asks for Digha hotels -> offers shown and selectable in Hotels -> select second hotel -> day picker switches a day to it -> chat further refinement ("make day 3 relaxed") keeps both selected hotels, both offers sets and day assignment -> previous plan version remains in Earlier plans.
- Record row evidence: `hotel_offers` contains both places, `hotels` contains both selected snapshots, days carry resolvable `hotelId`s, chat transcript has user + assistant summary naming hotels, routes anchor at assigned hotels.
- Re-run backend `pytest`, frontend tests/typecheck/build; screenshots at 1440 and 375 px.

**See:** the phone flow demonstrates two hotels selected for one trip discovered through chat, with per-day assignment and routes, and a refresh returning to the zero state.
## Phase K — standalone Google SSO (added 31 Dec 2026)

**Boundary:** this phase adds an optional identity flow only. The planner and plan APIs remain usable without login, and this phase does not assign plan ownership or alter database policies.

### Step 37 — Google OAuth login module (~45 min)

**Build:** use the existing Supabase JS dependency for Google OAuth with PKCE; add `/login` with sign-in, current-session display and sign-out; exchange the callback code at a fixed `/auth/callback`; add a visible sign-in link in the planner header. Show a clear configuration error when public Supabase settings are absent. Keep provider secrets in Supabase, never in the browser or repository. Keep the module explicit that plans are not user-isolated.

**See:** signed out, the planner works and `/login` offers "Continue with Google"; Google returns through `/auth/callback`, then the planner header identifies the account and offers sign-out (the header interaction is implemented in Step 39).

**Verify:** `npm test`, `npm run typecheck`, `npm run build`; check 375 px and 1440 px screenshots and contrast; with configured provider credentials, complete a real Google sign-in and sign-out. Until those external settings exist, report the OAuth end-to-end check as `UNVERIFIED` and identify the exact setup needed.

**Retires:** the absence of an app-level sign-in module. It does not retire anonymous plan access or make it private.

**Phase K exit criteria:**
- [ ] Login is optional and the planner remains usable signed out.
- [ ] Google OAuth uses PKCE and a fixed callback path; provider secrets stay in Supabase.
- [ ] The user can see the authenticated account and sign out.
- [ ] The login screen states that saved plans are not user-isolated.
- [ ] 375 px and 1440 px views, contrast and controls are checked.
- [ ] Build and tests pass; live OAuth is verified only after provider setup.

---

## Phase L — email/password authentication (added 31 Dec 2026)

**Boundary:** this is another optional Supabase Auth method. It does not gate the planner, assign plan ownership or change the anonymous plan policies. Passwords are never stored by Travio.

### Step 38 — Email sign-in and account registration (~45 min)

**Build:** add a labelled email/password form beside Google on `/login`; add `/register` with email, password and password confirmation. Use Supabase Auth `signInWithPassword` and `signUp`; send email-confirmation redirects through the existing `/auth/callback`; display distinct confirmation-required and signed-in outcomes. Validate required email/password and matching confirmation; set browser autocomplete appropriately and avoid logging credentials. Supabase Auth manages password hashing and credential storage. No custom password table, encryption, or account-to-plan migration.

**See:** at 375 px and 1440 px, email sign-in and account-creation forms are readable and keyboard-operable. A mismatched confirmation is rejected before an Auth request. With mocked Auth responses, sign-in success, provider error, signup requiring confirmation and signup with an active session each show the correct state. The Google option remains present.

**Verify:** focused tests assert the Supabase Auth calls, fixed callback URL and that mismatched confirmation never calls signup; `npm test`, `npm run typecheck`, `npm run build`; inspect `/login` and `/register` at both viewports. Do not create a real test account or send an email without the member's approval. Verify live email confirmation only after the project owner enables email auth and allows the callback URL.

**Retires:** email/password access for users who cannot use Google, without changing saved-trip access.

**Phase L exit criteria:**
- [ ] Email/password sign-in and registration use Supabase Auth only.
- [ ] Password confirmation mismatch is rejected and no password is logged or written to app tables.
- [ ] Email confirmation returns to the fixed callback and shows a clear next step.
- [ ] Google sign-in remains available and the planner remains usable signed out.
- [ ] `/login` and `/register` work at 375 px and 1440 px with keyboard-accessible labels and controls.
- [ ] Tests, typecheck and build pass; live email confirmation is only claimed after actual project setup.

---

## Phase M — post-login planner account control (added 31 Dec 2026)

**Boundary:** this improves navigation and session visibility only. Sign-in remains optional; saved plans remain anonymous and public under the existing access model.

### Step 39 — Return to planner with a signed-in account control (~35 min)

**Build:** after successful Google OAuth callback or email/password sign-in, navigate to `/` rather than leaving the user on the account-status screen. Add a client-side account control to the planner header: signed in, show a person/account icon, the provider profile name when available (otherwise email) and a sign-out button; signed out, show the existing sign-in link. Subscribe to Supabase Auth state so the header updates after local sign-out, and surface sign-out failures without silently clearing the apparent session. Do not change plans, API access, RLS or account ownership.

**See:** complete Google sign-in, land on the planner, and see the Google profile name plus sign-out. Email/password sign-in follows the same path; if no profile name exists, show the account email. Sign out and see the sign-in link return. The planner remains usable both ways; the header fits at 375 px and desktop.

**Verify:** focused tests cover the callback destination and email sign-in redirect; browser checks cover signed-out/signed-in header state, sign-out success and error, and 375 px overflow. Run `npm test`, `npm run typecheck`, `npm run build`; do not repeat external OAuth unless needed to verify the callback.

**Retires:** the sign-in page as the only place where account state is visible.

**Phase M exit criteria:**
- [x] Successful Google and email/password sign-in return to `/`.
- [x] The planner header shows the profile name when available (email fallback) and offers sign-out.
- [x] Successful sign-out restores the sign-in link; an error remains visible.
- [x] No plan ownership or API access behavior changes.
- [x] Header works at 375 px and desktop; tests, typecheck and build pass.

---

## Phase N — registration profile details (added 31 Dec 2026)

**Boundary:** collect only the fields requested for an optional account profile. Supabase Auth remains the account and metadata store; do not change planner access, plan ownership or password handling.

### Step 40 — Add profile details to account registration (~30 min)

**Build:** add first, middle and last name, gender, DOB and address to `/register`. Require only first and last name; keep middle name, gender, DOB and address optional. Gender options are Male, Female and Other. Validate trimmed names, the selected gender and a real DOB that is not in the future; submit the fields as Supabase Auth user metadata, omit blank optional values and compose `full_name` for the planner header. Do not add an extra phone field. *(At the time of this step, profile values were stored only in Auth metadata; Phase O adds a separate private profile row.)*

**See:** the registration page explains which details are optional; all fields are labelled and keyboard-operable. At 375 px the form is one column without horizontal overflow; at desktop it uses the existing auth card. Invalid or missing required values are rejected before the Auth request; a valid mocked request contains the expected metadata.

**Verify:** add focused tests for required names, optional fields, gender values, date validation and metadata shape; run `npm test`, `npm run typecheck`, `npm run build`; inspect `/register` at 375 px and desktop. Do not create a real account or send a confirmation email without the member's approval.

**Retires:** the email registration form's lack of the requested account profile details.

**Phase N exit criteria:**
- [x] First and last names are required; middle name, gender, DOB and address are optional.
- [x] Gender has exactly the requested Male/Female/Other choices.
- [x] Invalid DOBs, future DOBs and missing required names are rejected before Supabase Auth is called.
- [x] Valid profile details are submitted as Auth metadata; the header still uses the composed full name.
- [x] No extra fields or change to plan access/ownership.
- [x] Registration remains usable at 375 px and desktop; tests, typecheck and build pass.

---

## Phase O — private profile rows for all Auth users (added 31 Dec 2026)

**Boundary:** create one profile row for every Supabase Auth user, including both Google and email accounts. Profile rows are private to the matching authenticated user. Do not change anonymous plan access or copy passwords.

### Step 41 — Create and protect Supabase profile rows (~30 min)

**Build:** add a versioned Supabase migration that creates `public.profiles` linked to `auth.users`, copies profile metadata with a `SECURITY DEFINER` insert trigger, backfills existing users, and enables RLS with an authenticated `SELECT` policy requiring `auth.uid() = id`. Revoke anon access; grant no direct client insert/update/delete. Validate email first/last names at the Auth trigger boundary too. Keep trips and their policies untouched. The migration source is complete; applying it is an owner action because the Supabase project already exists.

**See:** after the project owner applies the migration, a newly registered email user and a newly created Google user each have exactly one profile row. Existing Auth users have a row as well. Each signed-in user can read only their own row; anon cannot read profiles.

**Verify:** review the SQL migration, apply it through the owner-controlled Supabase migration workflow, and verify row counts/provider rows without printing profile PII. Test read policies as two authenticated users and anon, and confirm plan policies are unchanged. The migration is prepared locally; live database application and RLS verification require the existing project owner.

**Retires:** Auth metadata being the only queryable app profile representation for each account.

**Phase O exit criteria:**
- [x] A migration creates a profile row linked by the Auth user ID.
- [x] The Auth insert trigger covers Google and email account creation; existing users are backfilled.
- [x] RLS permits only own-row reads for authenticated users; anon has no grants/policies.
- [x] The database does not store passwords in the profile row and trips remain unchanged.
- [ ] Migration applied to Supabase; verify both providers, existing-account backfill and own-row RLS against the live database.

---

## Decisions most expensive to reverse, and where they happen

| Decision | Step | Why it is there, and what it would cost to undo later |
|---|---|---|
| **Stateless: no identity, nothing stored** | 1 | Superseded by D21: plans are stored anonymously. The remaining irreversible choice is **no identity**, which is what would block "my trips" later. |
| **Location is a controlled search, never free text** | 2 | Every later step assumes a resolved place. Step 12 adds the Nuitee `placeId`; the place object and the weather geocode now hang off it. |
| **The plan JSON contract** | 3 / 15 | The renderer, the schema, the prompt, the label check and the spreadsheet all hang off it. Step 15 changes it once: hotel removed, cost relabelled. |
| **Weather is nullable, and the gap is a state** | 3 (fixture) / 5 (live) | Baked into the schema (`weather: null`), the prompt and the label check. Discovering it needed to be an error instead would touch all three. |
| **One model call, one structured response** | 4 | Per-day calls or streaming would change the route, the UI and the prompt. Retired by a 31-day real run in Step 4. |
| **One hotel per trip, chosen by the traveller, snapshot stored** | 14 | The plan's hotel reference, the saved row, the export and the verified-price state all depend on it. Superseded 19 Dec: multiple hotels / split stays (per-day `hotelId`, `hotels` list) are added; chat-discovered offers, selection and manual day changes are Phase J (Steps 33–36); per-hotel booking remains open. |
| **Hotel money is Nuitee money, never generated or converted** | 13 | If it were relaxed, every honesty metric (C9) would need re-testing. Keeping it means the model never touches hotel fields. |
| **Photos are supplier URLs, never rehosted** | 17 | The gallery, the PDF photo and the terms story all depend on it. Rehosting later adds storage, licensing and takedown work. |
| **One shared formatter, two documents** | 18 / 19 | Excel and PDF must agree on every label and day. Duplicating layout logic would let the two files drift and break metric 19. |
| **PDF is server-rendered from plan JSON** | 18 | Moving to a browser print or an external service would change the route, the bundle and the failure model; the current path is one in-memory function. |
| **Download is the only artifact** | 7 | Superseded by D21 for storage; the download remains the portable artifact and is rebuilt around the selected hotel in Steps 15, 18 and 19. |
| **Login does not gate plan access** | 24 | SSO is an optional standalone identity flow. Per-user trip privacy requires a separate backend/RLS design and migration. |

The rule that puts them in this order: **the earlier a decision is made, the fewer things sit on top of it.** Steps 1–4, 14, 17 and 18 carry every irreversible choice the product has.

---

## What we drop if we run short tonight

Drop in this order, and say in `REPORT.md` what was dropped:

1. **Step 9's visual finesse** — keep the contrast, tap targets and one radius; drop the extra spacing polish.
2. **Step 8's replace notice** — keep regenerate, drop the copy line.
3. **Step 6's places cache** — the type-ahead still works, it just re-queries.
4. **Step 6's Postgres rate limit** — keep the provider's hard spend cap only, and record that the endpoint is unprotected.
5. **Step 10's 20-trip audit** — run 8 trips instead, and state the sample size rather than claiming 20.
6. **Step 13's hotel-card polish** — keep photo, name, stars, rating, total and per-night; drop extra spacing, hover effects and the sort control.
7. **Step 14's saving of the full party/preference set** — keep the hotel snapshot and the plan itself; drop the extra columns temporarily and record it.
8. **Step 16's screenshot set** — keep the four states; drop retakes that only differ by spacing.
9. **Step 17's viewer motion and polish** — keep the keyboard support, focus return, alt text and 44 px controls; drop fades and transitions.
10. **Step 18's PDF cover styling** — keep the A4 layout, content, labels, photo/placeholder and footer; drop decorative colour blocks and cover art.
11. **Step 19's extra hotel fields in Excel** — keep name, address, total and verified time; drop stars/rating if time is short.

**Never drop, whatever the clock says:** the schema validation, the label check, the weather-gap sentence, the mandatory-field validations, the generic message on generation failure, the spend cap, and the attribution; **plus the sandbox "test bookings only" note, the occupancy summary matching the request, the search-time stamp on every hotel price, and the rule that only Prebook is shown as verified; and for Phase E: the photo host check, the 12/4 caps, the popup's Esc/focus/alt behaviour, both download formats producing openable labelled files, the single-photo rule, the labelled PDF placeholder, and the no-IDs/no-links rule, and the send-to-email option (Q45).** Those are the product's honesty; everything else is arrangement.

---

## Verification, stated once so it applies everywhere

- A step is **done** only when its Verify line has been run and its real output is pasted into `WORKLOG.md`. "Built" is not done.
- The tests must be able to fail. The date tests are written against the confirmed rules (A15, A17, A18), so a wrong rule fails them; the label tests strip a label and expect it back; the failure tests force the failure instead of waiting for one.
- The repo's `test` script points `node --test` at `tests/*.test.ts` (the old board test was removed), so units use the same runner — no new framework. `playwright-core` was already installed and drives the one browser flow through the local Chrome; `@playwright/test` was not needed.
- Every step appends one line to `WORKLOG.md`: what was built → the command → what it actually printed.
- Anything not run is written `UNVERIFIED:` in `REPORT.md`. A screenshot nobody looked at is not evidence.
- Nuitee tests split in two: **recorded fixtures** in the unit/Playwright suite (no network, deterministic) and **one live sandbox smoke** per build that spends vendor calls and records hotel count, price and prebook result in `WORKLOG.md`. A live smoke is required before claiming the hotel step works, but is not part of `npm test`.
- A photo step is done only when the gallery and popup were looked at at 375 px and 1440 px; a photo that does not load must show a labelled tile, never a broken-image icon.
- A PDF step is done only when the generated file was **opened and read page by page**, `file` says `PDF document`, and the page count matches the plan length; "the route returned 200" is not proof of a readable PDF.
- Both downloaded files are checked for label survival and for the absence of offer IDs and booking links before either download is called done.

---

## Build status — 26 Nov 2026, updated 1 Dec 2026 (actual, not planned)

The member asked for the whole working app in one instruction, so the per-step phone gates were collapsed into one vertical slice. What exists now:

| Step | Status | Note |
|---|---|---|
| 1 Skeleton | DONE | Next.js + CSS, deployed locally, 375/1440 screenshots taken |
| 2 Input | DONE | type-ahead via Open-Meteo geocoding; four date rules, server-validated; 21 unit tests |
| 3 Plan shape | DONE | Zod schema + day-by-day renderer; fixture plan rendered |
| 4 Generation | DONE | DeepSeek `deepseek-chat` through `https://api.deepseek.com/v1`; two real plans generated in 5–6 s each, schema-valid, saved, and labelled "Generated plan" |
| 5 Weather | DONE | live forecast inside the window; later days labelled; weather failure never errors |
| 6 Database | **PARTIAL** | `plans` table, RLS, four anon policies, grants (demo rows since deleted). **Not built:** rate limit, `gen_error`, `place_cache` |
| 7 Download | DONE | real `.xlsx`, two sheets, labels and attribution; Phase E adds the PDF |
| 8 Regenerate | DONE | submitting again creates a new saved plan; the old one stays in the list |
| 9 Polish | DONE | 18/18 contrast pairs pass; no horizontal overflow at 375 |
| 10 Audit | PARTIAL | build, tests, page, export and form flow verified; the full 20-trip audit was not run |
| 11 Form v2 | **DONE** | Adults, child ages, rooms, purpose, checkboxes, nationality; textarea removed; occupancy summary shown |
| 12 Nuitee places | **DONE** | Nuitee type-ahead returns `placeId`; Open-Meteo geocode fills weather coordinates; fallback kept |
| 13 Hotel list | **DONE** | `/api/hotels/search` returned 10 Paris offers; content merged; cards show photos, rating and totals |
| 14 Select + prebook | **DONE** | Prebook verified USD 4,492.96, badge shown; snapshot saved on the plan |
| 15 Plan/export v2 | **DONE** | Plan schema has no hotel; daily label says excl. hotel; Excel has hotel block and Notes |
| 16 Hotel audit + deploy | **PARTIAL** | Sandbox note and local smoke done; full 16/20-party audit and deploy not run |
| 17 Photo gallery + viewer | **DONE** | 12 hotel + mapped-room photos; dialog opens/closes; broken-image fallback |
| 18 PDF route | **DONE** | A4 PDF with embedded hotel photo, 2 pages read, labels and page numbers |
| 19 Two downloads + Excel update | **DONE** | Both buttons return valid files; Excel hotel block; no offer/prebook IDs found |
| 20 Photo/download audit + deploy | **PARTIAL** | Local gallery/PDF/screenshots and file checks done; deploy not run |
| 21 Currency + button states | **DONE** | INR/CAD/AUD/EUR rates and INR prebook verified; INR UI showed ₹91,439; buttons ghost → selected |
| 22 Daily currency | **DONE** | INR plan showed ₹3,500/₹4,000 per day labelled INR; Excel header `INR`; PDF `INR 3,500` |
| 23 Budget range + badge | **DONE** | ₹22,000–₹26,000 showed 3 in range / 7 outside, badge on Hôtel Malte, show-all revealed 10, no-match showed 3 nearest and no badge |
| 24 Standalone Google SSO | **DONE; PROVIDER CONFIGURED** | Local tests/build passed; member reports successful Google sign-in after completing Supabase/Google setup on 13 Dec |
| 25 Email/password auth | **DONE LOCALLY** | `npm test` 49/49, typecheck/build clean; password confirmation mismatch prevented Supabase request |
| 26 Post-login account control | **DONE LOCALLY** | Email and mocked Google PKCE flows return home; profile name, sign-out, mobile/desktop checks; tests/typecheck/build pass |
| 27 Registration profile details | **DONE LOCALLY** | Names, optional gender/DOB/address; validated and stored as Auth metadata; 53 tests, responsive checks and isolated build pass |
| 28 Private profile rows | **MIGRATION READY; LIVE APPLY PENDING** | Supabase migration creates/backfills profiles and applies own-row RLS; existing project not modified |

Also not built from the stack: Tailwind (the repo's own CSS is used), `@playwright/test`, rate limiting, the `gen_error` table, and the `place_cache` table. Each is recorded in `REPORT.md`. **Phases D, E, F and G are built and running locally; nothing is deployed.**

### Step 28 — Stripe Checkout gateway (implemented locally, 13 Dec 2026)

Replaced the in-app card form with Stripe Checkout (hosted, card-only) and manual capture: `POST /plans/{id}/checkout` creates the session for the verified prebook amount; `POST /plans/{id}/checkout/complete` verifies the PaymentIntent is `requires_capture` for that plan/prebook/amount/currency, calls `/rates/book` without guest card data (sandbox uses `ACC_CREDIT_CARD`), writes the booking, then captures and emails. A supplier refusal cancels the authorization (nothing charged). Verify: a $1,110.76 Stripe test-card booking returned CONFIRMED, the PaymentIntent captured 111076 USD, and the confirmation email arrived. Not built: Stripe webhooks (production must add `payment_intent.succeeded` handling), live supplier agency card, and storing Stripe ids on the `bookings` row.
