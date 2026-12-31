# PRD — Travio

**Status: DRAFT** · Owner: member · Written: 26 November 2026 · Rev 21, 31 December 2026 (auth decisions integrated after rebase)

This document answers exactly one question: **what are we building, and for whom.** It does not answer how.

> **Amendment, 15 Dec 2026 (agentic refinement loop).** The member asked for an agentic loop in the search result/build itinerary: a chatbot-style section in the plan result panel takes natural-language input and refines or changes the plan, including day-to-day activity changes relative to the selected hotel (or a new hotel choice). Decisions: PRD Q49–Q50. Q13 is amended: a chatbot refinement is a regeneration with a new version; the previous version stays saved. Implementation was completed locally on 18 Dec.

> **Amendment, 13 Dec 2026 (itinerary routes and maps).** The member asked for an autocomplete starting location, car or fly-then-rent mode, ordered daily routes for the itinerary's hotel/restaurants/attractions, mapped stops and route links with map-derived drive times. Q47 adds structured itinerary stops and a best-effort OpenStreetMap stack: Nominatim for place lookup, OSRM for approximate stop-order optimization and driving time, and OpenStreetMap directions links. In car mode day one starts at the selected starting location; in fly-then-rent mode the traveller selects an arrival airport near the destination, which starts the local driving route. Later days start and end at the selected hotel. The flight itself and airport waiting time are not routed or timed. Routes are calculated after a hotel is selected; an unmatched venue is omitted with a visible note, never assigned invented coordinates. The shared public map services are best-effort, have no SLA, and carry attribution. Decisions recorded as **Q47**.

> **Amendment, 27 Dec 2026 (Geoapify autocomplete).** The member chose Geoapify for destination and starting-location autocomplete, including airport suggestions. Both autocomplete paths now use Geoapify server-side; destination results are city-only, airports use the airport category and destination proximity, and the API key stays in the backend. It also replaces Nominatim for itinerary venue lookup. Nominatim remains only for reverse-geocoding hotel locality labels. Location results are attributed to Geoapify and OpenStreetMap contributors. This supersedes the Nominatim place-search portion of Q47; OSRM routing and OSM route links remain unchanged.

> **Amendment, 13 Dec 2026 (Google Maps links and My Maps export).** The member asked to add Google Maps as an alternative route viewer and provide a Google My Maps-compatible export. Q48 keeps OSM as the route source and adds Google Maps directions URLs built from provider-ordered points; longer routes are split into consecutive mobile-safe legs without dropping stops. A plan-level KML download includes ready route lines and points by day for manual import into My Maps. Google Maps recalculates directions when opened; those times are not represented as Travio/OSRM estimates. Travio does not sign in to Google or create/share a My Maps account map automatically.

> **Amendment, 13 Dec 2026 (Stripe is the payment gateway).** The member asked for Stripe to be the main payment gateway. The booking flow no longer takes card details in Travio's own form: the traveller confirms details, the backend creates a **Stripe Checkout Session** with **manual capture**, the traveller pays on Stripe's hosted page (test card `4242…` in test mode), and the backend verifies the authorization server-side before booking the hotel and capturing the payment. Capture happens only after the hotel returns CONFIRMED; if the hotel refuses, the authorization is cancelled and nothing is charged. Card data never reaches Travio's servers. Decision recorded as **Q46**; Q44's card-form wording is superseded.

> **Amendment, 12 Dec 2026 (send the chosen download to the user's email).** The member asked for an option to send the chosen PDF/Excel to the user's email, with the app asking for the email first. This adds **Q45** and a supply dependency: the Composio Gmail connector API key (stored redacted in `backend/.env` as `COMPOSIO_API_KEY`). Decisions recorded as **Q45**; affected sections annotated.

> **Amendment, 10 Dec 2026 (booking and payment via our own gateway).** The member asked to integrate payment together with the hotel API's booking, inside the user search flow. This supersedes Q22, D28, C10, metric 15, the Phase D exit criteria item on booking/guest PII, and Q32's no-booking-links rule. The booking uses the hotel API's `/rates/book` with an own-gateway card payment (`CREDIT_CARD` + `billingInfo` to the PCI endpoint); guest details are the traveller's details, used for the holder and for every room's guest entry. Decisions recorded as **Q44** (and amendments to Q22/D28/C10/metric 15/Q32/Q24).

> **Amendment, 26 Nov 2026 (after the build instruction).** The member asked for the plan to be kept in Supabase so it is still on screen after a refresh, using the publishable browser key. That reverses Q4's "download only, nothing stored" and the stateless decision the tech stack called the most expensive to reverse. Everything else here stands. Recorded as **D21**; §2 Q4 and §5 are annotated, and §4 item 9 now includes the stored copy.

> **Amendment, 1 Dec 2026 (real-time hotels and structured trip inputs).** The member asked for live hotel prices and availability from Nuitee Connect, and for the form to collect travellers (adults and children with ages), rooms, work/leisure purpose, preference checkboxes and nationality — with **no free-text preference**. This supersedes Q2's "weather only", Q8's tier-only hotel, Q15b's accommodation-inclusive daily figure, and Q3b's free-text preference. Hotels now come from live Nuitee offers for the whole stay; the traveller selects one, and Prebook verifies the final price. **Booking and payment remain out of scope (Q22).** Decisions recorded as **Q16–Q26** and **D22–D32**; affected sections are annotated below. The sandbox key supplied by the member was tested on 1 Dec and all four endpoints in the requested flow returned 200 (see `TECH-STACK.md` §9).

> **Amendment, 5 Dec 2026 (agentic research loop).** The member asked for the LLM to decide the total research tool calls, including weather and hotel APIs. This changes the orchestration: the model emits `tool_calls`, FastAPI validates and executes them, and the results return to the model until a bounded loop produces the plan. Tools are research-only (`resolve_place`, `get_weather`, `search_hotels`); Prebook and booking remain user actions. The destination stays a user-selected place. The run is autonomous with a live SSE activity trace; the model may recommend a hotel from live offers, but the traveller still selects and verifies the price. Decisions recorded as **Q40–Q43** and **D47–D50**. Implementation was completed locally on 5 Dec; the safety/audit pass remains.

> **Amendment, 6 Dec 2026 (standalone Google SSO).** The member asked for a Google SSO login module and chose a standalone sign-in flow. The `/login` page signs in with Google through Supabase Auth using PKCE, handles the OAuth callback, shows the current account and supports sign-out. **It does not gate the planner or change access to saved plans**: the existing anonymous plan APIs and database policies remain as they are. Decisions recorded as **Q58** and **D62**. Supabase/Google provider configuration and credentials remain deployment setup, not browser code.

> **Amendment, 6 Dec 2026 (email/password authentication).** The member asked for email-based sign-in, a new-user registration page, and passwords saved encrypted in the database. The product will use Supabase Auth's email/password signup and sign-in; passwords are handled and stored as one-way hashes by Supabase Auth, never reversibly encrypted or written to the app's plans table. `/login` offers email/password and Google; `/register` creates an account. This remains optional and does not attach saved trips to a user or gate the planner. Decision recorded as **Q59** and **D63**.

> **Amendment, 13 Dec 2026 (post-login destination and account control).** After successful Google or email sign-in, return the traveller to the planner home page instead of leaving them on an account-status screen. The planner header reflects the signed-in state with an account icon and the provider-supplied display name when available (including the Google profile name), plus a sign-out button. If no display name exists, show the account email; while signed out, offer the sign-in link. Signing out clears the local Supabase session and restores the signed-out header. This remains optional identity UI only; it does not make saved plans user-owned or private. Decision recorded as **Q60** and **D64**.

> **Amendment, 13 Dec 2026 (registration profile details).** The member asked `/register` to collect first, middle and last names, gender, date of birth and address. Require first and last names; the other fields are optional. Gender choices are Male, Female and Other. Store the submitted profile details with the Supabase Auth account; do not add unrelated fields such as phone number. This remains optional account registration and does not change planner access or trip ownership. Decision recorded as **Q61** and **D65**.

> **Amendment, 13 Dec 2026 (private database profile for every sign-in method).** The member chose an app-queryable `public.profiles` row for both Google and email accounts. A database trigger creates each row from Supabase Auth metadata; the migration backfills existing users. RLS permits an authenticated user to read only their own row; anonymous access, trip access and plan ownership are unchanged. Decision recorded as **Q62** and **D66**.

> **Amendment, 3 Dec 2026 (Travio name, logo and interface revamp).** The member supplied the product name **Travio**, a logo — navy globe with a gold paper plane and the Travio wordmark — and a visual reference, the Travelocity Canada search/results screen. This supersedes Q12's "Easy Travel AI Agent App" and sets the interface direction: a dense navy utility header, a search-style planning bar, a left trip-summary rail and horizontal hotel result cards on a white/off-white canvas. It is a **layout and brand reference only**: no Travelocity trademark, copy, member pricing, hearts/favourites, map inventory, "300+ properties" claim or booking flow is introduced. Decisions recorded as **Q38–Q39** and **D45–D46**; §9 records the tokens and layout rules.

> **Amendment, 2 Dec 2026 (daily-spend currency and hotel budget range).** The member asked that the estimated daily spend follow the chosen currency instead of always showing dollars, and that the traveller be able to set a **per-night price range** with the app recommending a hotel based on it. This supersedes Q25's USD-only daily figure (now Q36) and adds Q37. Decisions recorded as **Q36–Q37** and **D42–D44**. Implementation was completed on 2 Dec under Phase G.

> **Amendment, 1 Dec 2026 (currency choice and download-button states).** The member added a hotel-price currency selector — **INR, USD, CAD, AUD or EUR** — and asked that both download buttons start unselected, with colour applied only to the button the traveller actually picks. This supersedes Q15's "USD only" and Q21's USD figures: Nuitee is asked for prices in the chosen currency and returns them in that currency; **no conversion is done by the app**. The sandbox was verified on 1 Dec for all five currencies (rates returned INR 104,392.89, CAD 1,598.86, AUD 1,688.11, EUR 1,026.46; an INR prebook returned INR 104,392.89). Decisions recorded as **Q34–Q35** and **D40–D41**.

> **Amendment, 1 Dec 2026 (hotel and room photos, and a choice of Excel or PDF).** The member asked for real hotel and room photos, a click-to-expand popup, and the plan available as **both Excel and PDF with the traveller choosing the format**. This adds Q27–Q33 and D33–D39. Feasibility was checked against the sandbox on 1 Dec: hotel details returned **57 hotel photos** and **7 rooms with photos**, and a rate's `mappedRoomId` matched the room ID in hotel details, so a specific offer can show its own room photos. Images are public JPEGs on supplier CDNs (Nuitee's `static.cupid.travel` and hotel-brand hosts), typically 0.3–0.5 MB each. PDF generation is feasible server-side with a pure-JS PDF library; no headless browser is needed. The implementation plan is **not yet updated** — it waits for this PRD revision to be accepted.

> **Amendment, 19 Dec 2026 (multiple hotels / split stays).** The member asked for plans that can include more than one hotel, with split stays, e.g. a 5-day trip from Kolkata that selects one hotel in Sliguri and one in Darjeeling, with the Darjeeling stay for 2 days. This supersedes Q20's "one hotel per trip" and removes the "Multiple hotels per trip, split stays, room upgrades" not-building row. New rules: a plan may store several selected hotels (a `hotels` list, with the legacy `hotel` kept as the first), and each itinerary day may carry an optional `hotelId` (the offerId or hotelId of a hotel from the search results; it becomes binding when that hotel is selected). A day references at most one hotel; unassigned days have no hotel. Daily road routes anchor each day at that day's assigned hotel (the first/legacy hotel when a day has none). The example was checked for feasibility with public geocoding/OSRM: all three places resolve and every pair has a road route (Kolkata→Sliguri ≈ 752 km / ~613 min; Sliguri→Darjeeling ≈ 845 km / ~663 min; Kolkata→Darjeeling ≈ 636 km / ~498 min). Decisions recorded as Q51–Q53; affected sections annotated below.

> **Amendment, 19 Dec 2026 (multi-hotel chat selection and day changes — member clarification).** The member confirmed two product rules for the multiple-hotel amendment above. First, hotels found by the chat agent for another place must stay visible and selectable: the plan's **Hotels** section lists the offers from the agent's searches, grouped by searched place/day, with a **Select & verify** action on each offer; the chat reply names the hotels found and points to the Hotels section. Offers cannot exist only in saved data or the agent trace. Second, each day's hotel is shown by name (or "not selected yet" when its referenced offer has not been selected), and the traveller can change any day's hotel among the searched offers or selected stays; the change persists and recomputes that day's route. A chat refinement must preserve existing selected hotels, day hotel assignments and previous offers unless the instruction changes them. The zero-state on a fresh app load/refresh remains: search results start cleared, but the zero state must not hide offers produced by a chat refinement in the active session. Decisions recorded as Q54–Q56.

> **Read §2 first.** Every question is decided, and the five flag-points you were asked to confirm are confirmed: **A15** (a single-day trip is allowed), **A17** ("1 month" = one calendar month from the start date), **A18** (the horizon ends at the last day of the calendar year after next), **A19** (per-day volume is fixed by the sample itinerary), **A21** (the daily figure is for one person, accommodation included). What is left is supply, not decision — §8.

**A note on wording.** Your idea is quoted verbatim in §1, including the product words inside it. Outside quotation marks this document names no technology. The product name is **Travio** (Q38).

**Decided:** Q1 traveler · Q2 weather + live hotel rates/availability (amended 1 Dec) · Q3b type-ahead location; only location and dates mandatory · Q4 download + Supabase storage · Q5 day-by-day with meals, travel time, estimated non-hotel costs · Q6 one destination · Q7 weather gap → plan continues with a note; total generation failure → generic error, no plan · Q8b sightseeing as generated prose · Q9 current-to-future dates, ≤ 1 month, ≤ next 2 years · Q11 wording chosen by the assistant · Q12 product name **Travio** · Q13 regenerate only · Q15 currency (amended by Q34) · Q16 child ages · Q17 rooms auto-split · Q18 preference checkboxes · Q19 purpose affects plan and hotels · Q20 one live hotel per trip (amended 19 Dec: multiple hotels / split stays allowed) · Q21 real price display · Q22 prebook verify + immediate booking via our own gateway · Q23 nationality selector · Q24 sandbox for now · Q25 daily estimate excludes hotel · Q26 checkout day after end · Q27 on-demand hotel and room photos (12 + 4) · Q28 in-page photo popup · Q29 Excel or PDF, two buttons · Q30 A4 PDF with one hotel photo · Q31 text-only Excel with hotel details · Q32 no offer IDs or hotel links in downloads (bookingId/confirmation code may appear) · Q33 photo limits, lazy load and labelled failure · Q34 five-currency selector · Q35 neutral download buttons · Q36 daily spend in the plan currency · Q37 per-night budget range and best-value recommendation · Q38 Travio name and supplied logo · Q39 Travelocity-inspired layout without its features · Q40 LLM-driven bounded research loop · Q41 tool limits and partial plan · Q42 autonomous run with live trace, manual prebook · Q43 verified tool-calling model · Q44 booking and payment via our own gateway · Q45 send the chosen download to the user's email (Composio Gmail connector) · Q46 Stripe Checkout · Q47 autocomplete route origin, selected arrival airport for fly-and-rent, optimized daily road routes through geocoded itinerary stops, and OpenStreetMap route links with provider durations · Q48 Google Maps and My Maps export · Q49–Q50 agentic refinements · Q51–Q56 multiple hotels / split stays, chat-discovered hotel offers and manual per-day hotel changes · Q57 plan approval · Q58 optional Google SSO · Q59 optional email/password login and registration · Q60 post-login planner account control · Q61 registration profile details · Q62 private profiles for Auth users. *(Q8, Q15, Q15b and Q25's USD-only rule were superseded on 1 Dec / 2 Dec; Q12 was superseded on 3 Dec by Q38.)*
Supply remains: a sample itinerary (which fixes the per-day volume, A19), the original Travio logo file in a usable resolution (A36), and owner configuration for Supabase Auth providers, allowed callback URLs and email delivery. Every other product question and flagged assumption is confirmed.

---

## 1. What was said, and what it means for the build

**"Travel Assitant Agent"** *(the name you first wrote)*
**Decided (Q38): the product is called Travio.** The member supplied the name, the logo and the visual direction on 3 Dec. The name is short, travel-adjacent and does not promise a booking it cannot make. The logo lockup is a navy globe with a gold paper-plane mark and the wordmark **Travio**; it is used consistently in the header, browser metadata and the PDF/Excel headers.

**"call tools to get some info like weather, local sightseeing and hotels might be from google"**
**Decided (Q2): only weather is live.** Hotels and sightseeing come from the assistant's knowledge. Cost: the app cannot verify a hotel, a price, or an opening time, so every place claim is a suggestion — and Q11 hands the wording of that warning to the assistant, so it must be checked rather than trusted. *(Amended 1 Dec: hotels and their prices are now live via Nuitee — Q20. Sightseeing remains generated and unverified.)*

**"(tool call only to weather app)"**
This contradicted the sentence before it. **Decided (Q2): this parenthesis rules.** Cost: one integration, and a freshness risk no integration can fix (A12).

**"think and generate itinerary (LLM only no external tool call)"**
Generation reasons over what was gathered plus what it knows. **With Q5 and Q15b, that includes the costs**: money is generated too — no price feed. Cost: every figure is an estimate, and the only structured money is a tier band, not a number. *(Superseded 1 Dec: hotels now come from a live price feed — Q20 — and only the daily non-hotel spend is generated — Q25.)*

**"save in excel file (save the suggestion by agent)"**
**Decided (Q4): the traveler downloads the plan** and, per the 26 Nov amendment, it is also saved so it survives a refresh. No operator log, no account. Cost: one button, one file per plan, and a saved list that anyone holding the publishable key could read or delete.

**"save the suggestion by agent"**
The word "agent" hinted an operator record. **Q1 and Q4 settle it against that reading.** No operator view exists.

**"take inputs like date range and location and preference"**
**Decided (Q3b, Q9): location from a type-ahead list, dates from a picker, only those two mandatory.** Cost: no misspellings and no unresolvable places, so that failure disappears — but it depends on a place-search source behind the dropdown. The stack that follows supplies one, so no hand-maintained list is needed. Dates are bounded to current-or-future, at most a calendar month, at most two calendar years ahead. Preference is optional, so the app must produce a good plan with none at all.

**"generate a travel itinirary for the user"**
**Decided (Q5, Q8b, Q15b): day by day only**, with a hotel suggestion (name, area, tier band), meals, travel time, an estimated cost **per person per day**, and sightseeing as generated prose. Cost: five things per day, three of them estimates, plus free-form text that must still avoid prices, availability, and current opening times. *(Amended 1 Dec: the hotel is now one live offer selected by the traveller — Q20 — and the daily estimate excludes it — Q25.)*

**"for the user"**
**Decided (Q1): a traveler planning their own trip.** No accounts, one screen, one person's plan.

**"A very basic working app"**
"Basic" is the fence: one screen, one trip, no accounts (A4). "Working" means the whole path runs end to end and has been proven.

---

## 2. Check these first

All questions are answered. Each decision is recorded with what it removed from the build and what it promised the traveler.

**Q1 — Audience → THE TRAVELER.** One screen; no login is required to use the planner. Optional standalone Google or email/password sign-in is available at `/login` (Q58–Q59), but it does not claim or protect saved plans.

**Q2 — Live sources → WEATHER AND HOTEL RATES/AVAILABILITY (amended 1 Dec).** *(Original: weather only. Superseded by Q20.)* Live weather remains; hotel names, prices and availability now come from Nuitee Connect for the selected stay. Sightseeing knowledge is still generated and unverified; no live opening hours, routing, flights or events.

**Q3b — Inputs → LOCATION FROM A TYPE-AHEAD LIST; ONLY LOCATION AND DATES MANDATORY.** *(Superseded Q3's free text.)* No unresolvable locations; the dropdown is fed by a place search with a `placeId`, so no hand-maintained list is required. The preference is no longer free text: it is a checkbox set (Q18).

**Q4 — Save → DOWNLOAD, AND NOW ALSO STORED.** *(Superseded by the 26 Nov amendment.)* The plan is downloaded and also saved in Supabase so it survives a refresh. There is still no account: every saved plan is anonymous. Q10 closes as "the traveller only" for the download; the saved list is a new, anonymous history.

**Q5 — Itinerary → DAY BY DAY, WITH HOTELS, MEALS, TRAVEL TIME, ESTIMATED COSTS.** No hourly timetable; travel time and costs are estimates.

**Q6 — One destination.** No multi-city.

**Q7 — Failure → A WEATHER GAP NEVER BLOCKS A PLAN; ONLY A TOTAL FAILURE DOES.** *(Revised from "generic error, no plan".)* Two different cases, two different behaviours:
- **Weather unavailable** — the dates fall outside the live forecast window, or the lookup fails — **the itinerary is still generated**, and the missing weather is stated plainly: "Weather information is not available for these dates." The gap is never filled with invented weather, and if only part of the range has weather, the point where it stops is stated.
- **The plan itself cannot be produced** (the generator fails or returns something unusable) — the app shows "Application is not able to cater your request" and no plan.
Field validation for the two mandatory inputs stays specific (A16). Consequence, and a good one: the app works for any date in Q9's window, at the cost of a visible gap in weather coverage. The gap is now a first-class state to design and test, not an error path.

**Q8 / Q8b — Hotels: name, area, price band. Sightseeing: generated prose.** *(Q8 superseded 1 Dec by Q20–Q22.)* Hotels are now live Nuitee offers with a real price in the chosen currency, not a tier. Sightseeing stays generated prose. Still forbidden for sightseeing: verified price, availability, "open now", current opening hours.

**Q9 — Dates: current or future only, range ≤ 1 month, no further than the next 2 years.** Edges confirmed: a single-day trip is allowed; "1 month" means no longer than one calendar month from the start date; the horizon ends at the last day of the calendar year after next (A15, A17, A18). The hotel stay uses the same start and end dates, with checkout the day after the end date (Q26).

**Q11 — Trust wording chosen by the assistant.** Recorded as given. Consequence: wording varies per plan, so "every cost is labelled an estimate" is a property we must **check on every output**, not one guaranteed by design. If you ever want the warnings fixed and only the prose generated, that is a small change — the only place this document pushes back.

**Q12 — Name → TRAVIO (superseded 3 Dec by Q38).** *(Original: Easy Travel AI Agent App.)*

**Q13 — Regeneration → REGENERATE ONLY, NO EDITING.** The traveller changes inputs and generates again; the new plan becomes the one on screen. *(After the 26 Nov amendment, the previous plan is no longer destroyed: it stays in the saved list.)* Nothing can be edited.

**Q15 — Currency → CHOSEN AT PLAN TIME (superseded 1 Dec by Q34).** *(Original: USD only, no conversion.)*

**Q15b — Cost per person per day; hotel band is budget / mid / premium, no numbers.** *(Superseded 1 Dec by Q20, Q21 and Q25.)* The daily figure is now an estimated **non-hotel** spend per person per day (meals and local transport), labelled as excluding the hotel. The hotel is shown with its real Nuitee total for the stay in the chosen currency and a per-night equivalent (Q21, Q34). The only numbers the traveller sees are: real hotel price, real prebook price, and the estimated daily non-hotel spend.

**Q16 — Children's ages → ONE AGE PICKER PER CHILD (0–17).** Nuitee prices by age and requires the ages array; a count alone cannot be sent. The form asks for the number of children first, then one dropdown per child. If a child's age is missing, the form refuses submission. *(Evidence: sandbox `/hotels/rates` accepted `children: [8]` and returned a priced offer.)*

**Q17 — Rooms → AUTO-SPLIT, WITH A VISIBLE SUMMARY.** The user enters the number of rooms, adults and children. The app distributes adults as evenly as possible, keeps the children in rooms, and displays e.g. "Room 1: 2 adults + 1 child (8); Room 2: 2 adults". Limits: **1–5 rooms, 1–9 guests, and no more rooms than adults** (every room needs at least one adult). No per-room editor. The exact occupancies sent to Nuitee are shown back to the user before search.

**Q18 — Preference → CHECKBOXES, NO FREE TEXT.** Interests (multi-select): Food & drink, Museums & art, History, Nature & outdoors, Nightlife, Shopping, Family-friendly, Relaxation. Pace (single select): Relaxed / Balanced / Packed. The traveller may choose none and still generate a plan. No textarea and no free-text field remains anywhere in the form.

**Q19 — Purpose of travel → ITINERARY AND HOTEL RANKING.** One choice: Leisure or Work. Leisure favours later starts and central, high-rated hotels. Work favours efficient days, quieter hotels and notes workspace or late check-in only where the live hotel data supports it. The purpose never invents facts.

**Q20 — HOTELS → ONE OR MORE HOTELS FROM LIVE OFFERS; THE TRAVELLER SELECTS AND VERIFIES.** The hotel search is one of the agent's tools (Q40). Its real offers are shown with photo, stars, rating, address and total stay price; the LLM may mark one as its recommendation, but the traveller still selects them and clicks **Select & verify price**. Every day may reference one of the hotels from the search results (per-day `hotelId`, the offerId or hotelId); it becomes binding when that hotel is selected. There is no model-invented hotel and no hotel tier. A plan can be generated before any hotel is chosen; unselected hotels appear as "not selected yet" until chosen. Multiple hotels are allowed as split stays (19 Dec amendment). All offers returned by the agent for every searched place remain visible in the Hotels section until the traveller leaves the plan, and each day's hotel can be changed among searched offers or selected stays (Q54–Q56).

**Q21 — Hotel price display → STAY TOTAL + PER NIGHT, IN THE CHOSEN CURRENCY.** The main figure is the Nuitee `retailRate.total` for all rooms and the whole stay, in the currency chosen for the trip (Q34). Beneath it: "about X per night", computed from the same total and night count and labelled as an average. A line states taxes/fees exactly as returned by Nuitee. **The app never converts**: Nuitee is asked for the chosen currency; if it cannot return that currency, no price is shown.

**Q22 — Prebook → VERIFY AND BOOK THE SELECTED OFFER.** Selecting the offer calls Nuitee Prebook for the chosen `offerId` and shows the confirmed price and availability; if the price changed, the new price is shown with a plain note. The booking then starts immediately: the traveller pays with the own gateway (Stripe, via the hotel API's non-SDK card payment, `CREDIT_CARD` with `billingInfo`), then a booking form collects the traveller's details (firstName, lastName, email and phone for the holder; firstName, lastName and email for each room's guest entry), and the hotel API's `/rates/book` is called with the prebookId, holder, guests and payment. A booking is created only after payment succeeds and the booking form is complete.

**Q23 — Guest nationality → COUNTRY SELECTOR, DEFAULT INDIA (IN).** Nuitee requires `guestNationality`. The form shows a country dropdown defaulting to India and sends the ISO 2-letter code. Changing it changes the rates request.

**Q24 — Environment → SANDBOX KEY FOR NOW.** The supplied `sand_…` key is used locally and in the deployed app. Sandbox inventory and prices are test data; sandbox bookings are possible with the test card `4242…` (any CVV, future expiry) but are not real bookings. While the sandbox key is in use, the hotel section carries a visible **"Sandbox rates — test bookings only"** note next to the prices; the note is not optional, because showing test prices without it would be false. Production use requires a live Nuitee key and live Stripe test/live keys, which is a configuration change, not a rebuild.

**Q25 — Daily cost → EXCLUDES THE HOTEL, IN THE PLAN'S CURRENCY.** *(Currency amended by Q36.)* `costUSD` becomes `cost` — an "estimated daily spend per person, excluding hotel": meals and local transport only. It is generated in the currency chosen on the form (INR/USD/CAD/AUD/EUR) and labelled with that currency's symbol and ISO code. The label changes on screen and in both files. The real hotel price is never summed into this estimate, so the two cannot double-count.

**Q26 — Hotel checkout → THE DAY AFTER THE END DATE.** The end date is the last day of the trip, and the stay runs from check-in on the start date to check-out the next morning after the end date. A 1–10 Dec trip is check-in 1 Dec, check-out 11 Dec, and **10 nights**. Guard: a single-day trip is one night.

**Q27 — Photos → REAL NUITEE HOTEL AND ROOM PHOTOS, LOADED ON DEMAND.** Each hotel card uses the Nuitee `main_photo`. Opening a hotel's gallery fetches `/data/hotel` once and shows up to **12** of its `hotelImages`; the selected offer additionally shows up to **4** photos of the room its `mappedRoomId` points to. The gallery is cached for 5 minutes per hotel. If the mapped room has no photos, the hotel photos remain and the room line says "Room photos unavailable". The app does not store, rehost or resize the photos; it displays the URLs Nuitee returns. Credit "Photos: Nuitee" appears in the gallery and in the PDF's photo credit line.

**Q28 — Photo viewer → AN IN-PAGE POPUP, NOT A NEW TAB.** Clicking or tapping any photo opens a modal dialog showing a larger version, its caption (or the room name), a position counter, previous/next controls and a close button. `Esc` closes it, arrow keys move between photos, focus returns to the thumbnail that opened it, and the background does not scroll while it is open. Every photo has alt text from Nuitee's caption or the room name; a photo with neither gets a plain "Hotel photo" / "Room photo" label. It works at 375 px with touch-sized controls.

**Q29 — Downloads → EXCEL OR PDF, CHOSEN BY THE TRAVELLER.** The plan screen shows two buttons, "Download Excel" and "Download PDF". **Both start unselected (identical secondary styling); only the button the traveller clicks takes the filled brand colour.** Both produce the same plan and the same labels; only the format differs. There is no format dialog and no automatic choice. A failed download shows a specific error and changes nothing on screen. After a download finishes, the plan screen also offers "Send to my email"; the app asks for the email first (simple format check), and on confirmation the same file is sent to that address via the Composio Gmail connector.

**Q30 — PDF → A4 PORTRAIT, FULL PLAN, ONE HOTEL PHOTO.** The PDF carries the same sections and labels as the Excel sheet: trip summary, selected hotel (name, address, price, per-night average, verified time), each day's meals, travel time, non-hotel estimate, sightseeing and weather (including the gap sentence). It is A4 portrait, uses the product's colours for the cover and headers, and repeats the estimate/live-price labels and attribution on every page. It embeds **one photo: the selected hotel's main photo**. If that image cannot be fetched, the PDF is still generated with a clear "Hotel photo unavailable" placeholder; a missing image never fails the download. No offer ID and no booking link appears (Q32); the booking's bookingId and confirmation code may appear.

**Q31 — EXCEL → TEXT-ONLY, WITH HOTEL DETAILS.** The Excel file keeps its current text layout and does **not** embed photos. It gains the selected hotel's name, address, total price, per-night average and verified time, with the same labels as the PDF. No offer ID and no booking link appears (Q32); the booking's bookingId and confirmation code may appear.

**Q32 — DOWNLOADS → NO OFFER IDS OR HOTEL LINKS.** Neither file contains the Nuitee `offerId` or hotel URL or any booking link. It contains the hotel name, address, price, per-night average and the time the price was searched/verified. This keeps internal supplier identifiers out of a file the traveller may share. The booking's `bookingId` and confirmation code may appear (the member confirmed they may). The emailed copy carries the same content as the downloaded file.

**Q33 — PHOTO LIMITS AND FAILURE.** At most 12 hotel photos and 4 room photos load per gallery; the rest stay on Nuitee. If hotel details fail, the card still shows its `main_photo` and the gallery shows "More photos are unavailable right now" rather than an empty box. Photos load lazily as the gallery opens, never as part of the initial plan render.

**Q34 — Currency → FIVE OPTIONS, CHOSEN BEFORE THE PLAN IS BUILT.** The form offers a dropdown: **INR, USD, CAD, AUD, EUR** (default USD). The choice is saved with the plan and sent to Nuitee on every hotel rates and prebook call; every hotel figure on screen, in the Excel and in the PDF uses that currency, with the ISO code shown beside it. The app does **no conversion** and accepts no price Nuitee returns in another currency. The daily non-hotel estimate is generated in that same currency (Q36). Changing currency means generating a new plan.

**Q35 — Download buttons → NO DEFAULT SELECTION.** Both buttons render as secondary (outlined) controls. Clicking one applies the filled brand colour to that button only; the other remains outlined. No button is highlighted on page load, and the selection is not a recommendation of a format.

**Q36 — Daily estimate → GENERATED IN THE CHOSEN CURRENCY.** The model is told the plan's currency (ISO code) and must estimate meals and local transport in it; the app does **no FX conversion**. The figure is stored as an amount plus the plan currency, shown with the currency symbol and ISO code on screen, and with the ISO code in Excel and PDF. It remains an estimate, not a quote. If the model's number looks implausible for that currency, the label still says it is an estimate; the app does not silently convert or clamp it.

**Q37 — Hotel budget range → MIN/MAX PER NIGHT, SET IN THE FORM, WITH A BEST-VALUE RECOMMENDATION.** The form gains optional **minimum** and **maximum** nightly price fields in the chosen currency (blank = any). The basis is the **total for all rooms divided by nights**, i.e. the same "about X per night" shown on each hotel. Both fields are numeric and validated (≥ 0, max > 0, min ≤ max); there is no free text. The range is saved with the plan; changing it means generating a new plan.

- Live offers inside the range are shown; out-of-range offers are hidden with a line such as "6 offers outside your range" and a **"Show all offers"** view-only button. Showing all does **not** change the saved range or the recommendation.
- Inside the range, the app marks **one** hotel "Best value in your range": highest rating per unit of per-night price (rating ÷ per-night); ties go to the higher rating, then the lower total. If no hotel has a rating, the cheapest in range is marked instead. The badge is a recommendation, **not** an automatic selection; the traveller still clicks Select & verify.
- If **no** hotel falls inside the range, the app does not invent one: it says "No hotels inside your range" and shows the nearest offers above and below, with the same view-only "Show all offers" option. No "Best value" badge is shown for a range with no match.
- With both fields blank, there is no filter and the best-value badge is chosen across all offers.

**Q38 — Brand → TRAVIO WITH THE SUPPLIED LOGO.** The product name is **Travio**. The full lockup is the supplied navy globe + gold paper-plane mark + Travio wordmark. It appears in the header, the browser title/favicon, the PDF cover and the Excel title. The logo is never stretched, recoloured, cropped into the wordmark, or replaced with a generic plane icon. On the navy header, use a reversed lockup (white wordmark, gold plane); if only the supplied light-background raster exists, place the original on a white panel until the reversed asset is produced (A36). Minimum digital height 28 px; clear space at least the height of the "T" on every side; alt text "Travio".

**Q39 — Interface direction → TRAVELOCITY-STYLE SEARCH/RESULTS DENSITY, ADAPTED TO THIS PRODUCT.** The page takes the *layout language* of the supplied Travelocity screen, not its content: a navy utility header with the logo, a white search-style planning bar, a left rail for the trip summary and budget, and a right column of horizontal hotel result cards with the photo left, details middle and price right. On a laptop the rail is sticky; at 375 px everything is one column. It does not add a map, favourites, member discounts, "300+ properties", property-name search, home listings or a booking flow, because none of those are in scope. The full tokens and layout rules are in §9.

**Q40 — Research orchestration → MODEL-DRIVEN, BOUNDED TOOL LOOP.** The LLM decides which research tools to call and in what order: `resolve_place` (geocode the place the user selected), `get_weather` (Open-Meteo, with a MET Norway fallback), and `search_hotels` (Nuitee rates + content). FastAPI remains the executor: the model emits structured tool calls, the app validates the arguments and calls the API, then returns the result for the next model turn. The model never holds an API key, never calls an arbitrary URL, and has no Prebook or booking tool. The destination remains a user-selected dropdown; the LLM cannot silently change dates, occupancy, currency, budget or place.

**Q41 — Tool budget and failure → CAPS, PARTIAL PLAN, LABELLED ERRORS.** One run is capped at **6 model rounds, 8 tool calls, 2 hotel searches and 180 seconds**. On the cap, the app keeps the validated partial plan/weather/hotel findings, labels it "Research stopped at the tool limit", and offers retry — it does not present an unvalidated blob. A failed tool is a labelled step; the model may retry once or continue without it. A model that cannot act within the caps is a failed run, not an infinite loop.

**Q42 — Agent UX → AUTONOMOUS RUN, LIVE TRACE, MANUAL PREBOOK.** Submitting the form starts the run and shows an activity timeline over SSE: place resolution, weather lookup, hotel searches, itinerary writing, with running/success/failure states. The traveller can cancel. Hotel results come from the agent's tool result; the existing cards, budget filter, photos and selection stay. An "AI recommendation" badge is allowed only when the LLM's hotel ID matches a real returned offer; otherwise the deterministic best-value badge is used. **Prebook is always a user click.** The trace is an expandable UI panel only and is not included in Excel/PDF. A manual "Search hotels again" remains as a fallback.

**Q43 — Model requirement → VERIFIED TOOL CALLING, PINNED, WITH FALLBACK.** The agent model must pass a reliability harness: schema-valid tool arguments, correct tool choice, multi-turn use of results, stopping within the caps, error handling and resistance to instructions embedded in tool results. The model/version is pinned and recorded. The current DeepSeek path passed a two-turn smoke test (it returned a valid `get_weather` call and then used the result), but that is not sufficient for production. If the model misses the thresholds, switch models or keep the deterministic pipeline for that run; do not build the UI on an unverified model.

**Q45 — SEND THE CHOSEN DOWNLOAD TO THE USER'S EMAIL.** After a download finishes, the plan screen also offers "Send to my email". The app asks for the email first (simple format check), and on confirmation the same file is sent to that address via the Composio Gmail connector. The emailed copy carries the same content as the downloaded file (Q32 still applies). A failed send shows a specific error and changes nothing.

**Q47 — DAILY ROUTES AND MAPS → GEOAPIFY AUTOCOMPLETE, OPTIMIZED OSM ROAD ROUTES.** Destination cities, starting locations, nearby airports and itinerary stop names are looked up through Geoapify server-side; free-typed origin text is never geocoded silently. Destination suggestions are city-only, and airport suggestions are category-filtered and biased toward the destination. In **Car** mode, day one starts at the selected location. In **Fly, then rent a car** mode, the traveller selects an arrival airport near the destination; that airport is the first point on day one. The Geoapify key stays in the backend and search results carry Geoapify/OpenStreetMap attribution. Flight routes and flight/airport waiting times are outside scope. The itinerary has structured restaurant and attraction stop names; FastAPI geocodes them through Geoapify. After the traveller selects and verifies a hotel, OSRM optimizes each day's road-stop order using an approximate trip solver and returns route duration, distance and geometry. Day one ends at the hotel; subsequent days start and end there. Results show the ordered matched stops, estimated drive duration, unmatched-stop count and an OpenStreetMap directions link. If location matching or routing fails, no travel time is fabricated; the page says routing is unavailable and the itinerary remains usable. Geoapify has quota/rate limits; public OSRM is best-effort and has no SLA. No live traffic, guaranteed arrival time or flight routing is claimed.

---

## 3. Who this is for

**Primary: the leisure traveler planning one trip for themselves.**

- **What they are trying to get done:** turn a vague idea — "five days in Lisbon in March, food and walking, two of us" — into a day-by-day plan with places, meals, travel time, and a rough non-hotel spend in their chosen currency, plus a real hotel whose price they can verify — a plan they trust enough to use, with a hotel they trust enough to shortlist.
- **What they bring:** a destination from a list, dates from a picker, adults, children and their ages, rooms, work/leisure, preference checkboxes, and a nationality.
- **What they fear:** the same ten attractions everyone gets; a plan that ignores weather; wasted days; a hotel price that changes or is stale; a sold-out hotel shown as available; fees hidden until the end; a hotel that looks nothing like its photos; photos that will not open or are too small to judge; an estimate read as a quote; and — after Q13 — regenerating and losing the plan they preferred.
- **What success feels like:** they read the plan once, browse a hotel's real photos at full size, choose a hotel whose price they verified, think "yes, I'd do that", and download the plan in the format they want.
- **Why they would abandon:** a dead end at "Application is not able to cater your request" when generation itself fails (Q7); a hotel search that shows no offers without saying why; a price that differs silently from what prebook confirms; a photo gallery that is empty, slow or cannot be enlarged; a download that produces an empty, broken or unopenable file; a plan that quietly implies weather it does not have; or any moment where the app sounds certain about what it cannot know. A clearly labelled weather gap is acceptable to them; a silent or invented one is not.

**Secondary — the first-time viewer in a demo.** One clean run decides their view; hence §7 measures a complete run.

**Not an audience:** a travel professional producing client plans (Q1); anyone browsing past plans (Q4).

---

## 4. Scope, locked

**In scope:**

1. One screen with a location type-ahead, a date picker, adults, children (with one age picker per child), rooms, work/leisure, preference checkboxes (interests + pace), and a nationality selector. No free-text preference exists.
2. Validation refusing a submission missing location, dates, adult count, a child age, or a nationality, with a specific reason for each; refusing parties over 5 rooms or 9 guests; dates outside Q9's window are refused. Interests and pace are optional.
3. A live weather lookup for the selected location and every date inside the live forecast window; dates beyond it are a labelled gap (Q7), not an error.
4. An agent-driven live Nuitee hotel search for the destination, stay dates and occupancy, showing up to 10 offers with photo, stars, rating, address and total stay price in the chosen currency; the list is filtered to the traveller's optional nightly range, one in-range hotel may be marked as the AI recommendation (validated against the tool result), and the traveller selects and verifies one or more hotels (Q20, Q37, Q40, Q42; multiple hotels / split stays allowed since 19 Dec).
5. Real photos: up to 12 Nuitee hotel photos per gallery, loaded on demand, plus up to 4 photos of the selected offer's mapped room; every photo opens in an in-page modal with caption, previous/next, keyboard support and a close control (Q27, Q28, Q33).
6. A Prebook verification of the selected offer, showing the final price and availability; if the price moved, the new price is shown with a plain note. Then the booking flow: pay with the own gateway, then a booking form with the traveller's details (used for the holder and for every room's guest entry), then the hotel API's `/rates/book`. Guest details are collected only for the booking form.
7. A day-by-day itinerary from the inputs plus whatever weather is available, using the assistant's knowledge for places and meals. Each day carries: meals, travel time, one estimated **non-hotel spend per person for that day in the chosen currency**, and generated sightseeing prose. The selected hotel applies to every day.
8. Regenerate: change inputs, generate again, new plan replaces the shown one. No editing.
9. Every estimate labelled as an estimate; the hotel price shown as live, with its stay total, per-night average and the taxes/fees exactly as returned by Nuitee.
10. Confidence labels for place items and costs, in assistant-chosen wording, verified on every plan.
11. "Application is not able to cater your request" with no plan only when the itinerary cannot be generated at all; a day without weather never triggers it, and instead carries "Weather information is not available for these dates" (Q7); a hotel or photo failure never deletes the plan and instead shows a labelled "unavailable" state.
12. Two download buttons, **Excel** and **PDF**, producing the same plan and labels in either format; the PDF is A4 portrait with one selected-hotel photo and a labelled placeholder if that image cannot load; the Excel is text-only with the hotel details; neither contains an offer ID or a booking link (Q29–Q32); the booking's bookingId and confirmation code may appear. After a download, the app also offers "Send to my email"; it asks for the email first, and on confirmation the same file is sent to that address via the Composio Gmail connector.
13. A saved copy so the plan is still there after a refresh (26 Nov amendment), including the traveller's inputs, the chosen hotel snapshot and the verified price.
14. Works on a phone, one column, including the hotel list, the photo gallery, the popup and the occupancy summary.
15. The Travio brand and the Q39 layout direction: logo-led navy header, search-style planning bar, trip-summary rail, horizontal hotel cards and a consistent navy/gold/white palette across the screen and downloads.
16. An agent activity timeline for a real run: tool steps with running/success/failure states, cancel, retry after a cap/failure, a partial-plan banner, and an expandable UI-only trace of tools, counts and timings (Q40–Q43).
17. A starting-location autocomplete and a car / fly-then-rent choice. Fly-then-rent requires choosing an arrival airport near the destination; the airport is the road-route origin, not a modeled flight endpoint.
18. Structured restaurant and attraction stops per itinerary day. After a hotel is selected and verified, geocode those stops and optimize the daily road order using OpenStreetMap-based routing. Show matched stops on the route, provider duration/distance and an OpenStreetMap directions link; disclose any unmatched stops and exclude them rather than invent coordinates.
19. Day one starts at the selected origin/arrival airport and ends at the selected hotel; later days start and end at that hotel. Estimated road duration excludes flights, traffic, parking and airport waiting. A failed free map lookup shows a labelled unavailable state, never a made-up 30-minute estimate.

20. For each ready route, offer an alternative Google Maps directions link that preserves all points in order, splitting into mobile-safe consecutive legs if needed. Offer a KML download of ready daily route geometry and points for manual import into Google My Maps.
21. Two downloads, **Excel** and **PDF** (Excel always available; PDF only once the plan is finalized). **Excel** and **Excel sent to my email** are always available, even for a draft or pending-approval plan; **PDF** and **PDF sent to my email** are available only after the approver approves. The traveller requests approval from the plan; an approval email is sent to the fixed approver address, and the approver approves or rejects with one-click links. Approve sets the plan `finalized`; reject leaves the plan `draft`.
22. A standalone `/login` module starts Google OAuth through Supabase Auth, completes the PKCE callback, shows the signed-in account and supports sign-out. It does not gate the planner or change trip access (Q58).
23. Email/password sign-in on `/login` and account creation on `/register` use Supabase Auth. Passwords are never stored by the app; the planner remains usable signed out and saved trips remain anonymous (Q59).
24. After successful Google or email sign-in, return to the planner and show the signed-in display name (email fallback) and sign-out controls in the header; restore the sign-in link after sign-out (Q60).
25. `/register` collects first, middle and last names, gender, date of birth and address; only first and last name are required, and gender offers Male, Female and Other (Q61).
26. Every Google or email Auth user has a private `public.profiles` row, existing users are backfilled, and RLS exposes only the current user's own row; trips remain anonymous (Q62).

**Rules confirmed and now locked:**
- A single-day range is allowed. The maximum is one calendar month from the start date. The horizon ends at the last day of the calendar year after next (A15, A17, A18). The hotel stay is the same range; checkout is the day after the end date (Q26).
- The per-day number of suggestions is whatever the sample itinerary shows (A19). Until that sample exists, the day's length is not fixed.
- The daily figure is the estimated **non-hotel** spend for one person for that day in the plan's currency, meals and local transport only (Q25, Q36), and the label says so. The hotel is priced separately from live Nuitee data (Q21).
- Hotel money is never estimated, rounded to a fake precision, or converted. It is shown exactly as Nuitee returned it, in the chosen currency, with the time of the search. If Nuitee returns no price, no price is shown.
- Occupancy sent to Nuitee is exactly the summary the traveller saw: rooms, adults per room, and every child's age (Q16, Q17).
- A chatbot refinement is a regeneration: each refinement creates a new plan version; the previous version stays in the saved list (Q13 as amended).

Nothing here is expanded beyond what the idea and your answers state.

---

## 5. Not building, and why

This is the list to read back to the client.

| Not building | Why |
|---|---|
| Booking without the own-gateway payment, or own-gateway payment without the book call | Not in scope (Q44); the card is handled by the own gateway, and the booking is created only after payment succeeds and the booking form is complete. |
| Live flight booking, flight routing, train/transit routing, live traffic or guaranteed arrival times | Q47 covers only best-effort, map-derived road routes between itinerary stops; flights and real-time traffic remain outside scope. |
| Multiple hotels per trip, split stays, room upgrades | Only multiple hotels from live offers are added (19 Dec amendment); room upgrades remain out. |
| Verified prices, quotes, live rates | Costs are estimates by construction. The hotel price is live but not a quote: the prebook price is treated as final for the verified state, the booking total is shown once a booking is created, and availability can change. |
| Hotel tiers (budget / mid / premium) | Replaced by real offers with real prices (Q20). |
| Numeric hotel price ranges or fabricated band thresholds | The price is the exact Nuitee total, never a made-up range. |
| Downloading, rehosting or editing Nuitee photos | Photos are displayed from Nuitee's URLs only; no gallery download button, no crop or retouch, no copy stored by the app (Q27). |
| Photos on the hotel list beyond the main image | The list loads one image per card; full galleries are on demand to keep the page light (Q27, Q33). |
| PDF/Excel with internal offer IDs or hotel links | Downloads carry the public facts only (Q32); no offer ID or hotel link appears; the booking's bookingId and confirmation code may appear. The emailed copy carries the same content as the downloaded file. |
| Photo galleries in the Excel file | Excel stays text-only (Q31). |
| A PDF with every photo | The PDF embeds only the selected hotel's main photo, to keep it printable and fast (Q30). |
| Current opening hours or "open now" | Knowledge has a cutoff (A12). |
| Live traffic, flight/train directions, navigation turn-by-turn inside Travio | Q47 provides OpenStreetMap directions links and approximate road times; external map navigation remains the map provider's responsibility. |
| Multi-destination or multi-city trips | **Q6.** |
| Free-typed locations and free-text preferences | **Q3b, Q18.** |
| Specific diagnostics on failure | **Q7:** one generic message when generation fails. Weather and hotel failures are labelled states, not the generic message. |
| Long-range or historical weather | The live source forecasts a limited window. Days outside it are marked unavailable (Q7). |
| Editing the itinerary after it is generated | **Q13: regenerate only.** *(Amended 15 Dec 2026: a chatbot refinement is a regeneration — each refinement creates a new version; the previous version stays saved.)* |
| Keeping the previous plan when regenerating | Regenerating no longer destroys it: the previous plan stays in the saved list (26 Nov amendment). A chatbot refinement is also a regeneration (15 Dec). |
| Required login, plan ownership, or account-gated access | Q1 and Q58–Q62. Sign-in is optional and standalone; saved plans remain anonymous and current planner access is unchanged. |
| A custom password table or reversibly encrypted passwords | Supabase Auth owns email credentials and stores passwords as one-way hashes; the app never stores the user's password in its own tables (Q59). |
| Sharing or collaboration | Not in the idea. |
| Visa, entry, safety, insurance, medical advice | Regulated and high-liability. |
| Real-time alerts or re-planning during the trip | A different product. |
| Native mobile apps | One responsive screen. |
| Email or calendar delivery | Not stated. |
| Currency conversion | Hotel prices are requested in the chosen currency (Q34), and daily estimates are generated in it (Q36); the app never converts and refuses a mismatched hotel currency. |
| Showing out-of-range hotels by default | Out-of-range offers are hidden with a count; "Show all offers" is a view-only control (Q37). |
| Auto-selecting the recommended hotel | The best-value hotel gets a badge only; the traveller still selects and verifies (Q37). |
| Changing the saved budget range without regenerating | Showing all offers is view-only; changing the saved range means a new plan (Q37). |
| Operator dashboard or stored records | Q1 + Q4. |
| An LLM that calls APIs directly | The model only emits tool calls; FastAPI executes and validates them (Q40). |
| An autonomous Prebook/booking tool | Prebook stays a user click; no booking or payment tool exists (Q42). |
| Arbitrary tool names, URLs or endpoints | Only the fixed research-tool registry is accepted (Q40, Q43). |
| The LLM changing form values | Dates, occupancy, currency, budget and destination are locked to the form; invalid tool arguments are rejected (Q40). |
| Tool trace in Excel/PDF | The trace is a UI-only diagnostic panel (Q42). |
| A clone of Travelocity's content or features | The supplied screen is a **layout reference only** (Q39): no Travelocity logo, trademark, copy, member pricing, hearts, map inventory, property search, home listings, "300+ properties" claim or booking flow. |
| Invented supply claims or ratings | The app shows only live Nuitee inventory and its own recommendations; no "300+ properties" or review count that Nuitee did not return. |
| A map search, custom full-screen map, or neighbourhood filters | Q47 limits maps to route results and ordered trip stops; the left rail remains a trip summary. |
| Automatic Google My Maps account integration or map creation | Q48 uses a KML file the traveller imports and shares themselves; no Google sign-in or account access is requested. |
| Favourites, member discounts, "reserve now, pay later" | Not built; they imply account/payment features the PRD excludes. |

---

## 6. Phasing

**Phase 0 — Setup (blocking).** The sample itinerary, which is both the acceptance test and the definition of per-day volume (A19). The place search comes from the chosen stack, so there is no list to maintain. The Nuitee sandbox key is supplied and tested (Q24). No decisions are outstanding.

**Phase 1 — One trip, one itinerary.** The form (type-ahead, bounded date picker, adults, children's ages, rooms, purpose, interest and pace checkboxes, nationality, currency, optional nightly min/max), validation, the live weather lookup, the labelled weather-gap path, and the full day-by-day itinerary with meals, travel time, per-person non-hotel estimate in the chosen currency, and sightseeing prose, labelled and shown. Submitting again regenerates and replaces. Prove it end to end on one real trip.

**Phase 2 — Take it with you.** The download in the traveller's chosen format: Excel or PDF, one file per plan, repeating every label and including the hotel snapshot. The PDF carries the selected hotel's photo (or a labelled placeholder); the Excel stays text-only.

**Phase 3 — Trust and polish.** The labelled weather gap and the generic failure path (Q7), label checks on every plan (Q11), the "regenerate replaces your plan" note (Q13), empty states, phone layout, final look.

**Phase 4 — Real-time hotels (added 1 Dec).** The Nuitee integration in the order the member specified: (1) destination via `/data/places` → `placeId`; (2) hotel content via `/data/hotels`; (3) live rates via `POST /hotels/rates` with rooms, adults and child ages; (4) Prebook verification for the chosen offer. The UI adds the hotel list, the occupancy summary, the selection state and the verified-price state. A hotel failure degrades to a labelled "hotels unavailable" state — it never destroys the itinerary. Booking and payment are in scope via the own-gateway flow (Q44).

**Phase 5 — Photos, both downloads and currency (added 1 Dec).** The photo gallery: main photo on each card, up to 12 hotel photos and 4 mapped-room photos loaded on demand, and an accessible in-page viewer. The currency dropdown (INR/USD/CAD/AUD/EUR) is sent to Nuitee and shown on every hotel figure, including the daily estimate. The download split: two neutral buttons; the clicked one takes the brand colour; Excel and PDF carry the same plan, labels, currency and public hotel facts, with no offer IDs or booking links; the booking's bookingId and confirmation code may appear.

**Phase 6 — Nightly budget range and recommendation (added 2 Dec).** Optional min/max nightly fields in the form, saved with the plan in the chosen currency. The hotel list is filtered to the range, out-of-range offers are hidden behind a count and a view-only "Show all offers", and the best-value in-range hotel is badged. No in-range offers means a labelled nearest-offers state, never an invented hotel.

**Phase 7 — Travio brand and interface revamp (added 3 Dec).** Apply Q38/Q39: save the supplied logo asset, add the navy header and reversed lockup, switch headings to the new sans pairing, restyle the form as a search-style planning bar, add the trip-summary rail and restyle hotel results as horizontal cards. The itinerary stays readable and the existing labels, photo dialog, downloads and 375 px behaviour remain intact. No new product features are added.

**Phase 8 — Agentic research loop (added 5 Dec).** The LLM chooses the research tools; FastAPI executes `resolve_place`, `get_weather` and `search_hotels` under strict validation and the Q41 caps. The UI gets a live SSE activity timeline, cancel/retry, a partial-plan state, hotel offers from the agent, an AI recommendation badge constrained to real tool results, and a UI-only trace. Prebook and booking remain manual. The deterministic pipeline stays as a fallback until the model passes the Q43 harness.

**Phase 9 — Standalone Google SSO (added 6 Dec).** Add an optional `/login` route and a Google OAuth PKCE flow through Supabase Auth, including a fixed `/auth/callback`, signed-in account state and sign-out. Keep the planner public and do not alter anonymous plan ownership or policies. Provider credentials and allowed redirect URLs are deployment setup; never place the Google client secret in frontend code.

**Gate:** don't polish before Phase 1 has been run end to end and its output read. The hotel integration is proven against one real sandbox search before its UI is styled. The gallery is proven against one real hotel's photos before the popup is styled, and both files are opened and read before either download is called done.

---

## 7. Success metrics

Numbers are **proposed targets** (A9) until confirmed.

1. **Completion:** 9 of 10 first-time users go from empty form to a full itinerary in one sitting; median under 5 minutes.
2. **Coverage:** 100% of itineraries cover every date in the range, and every day carries all four generated contents (meals, travel time, per-person non-hotel estimate in the plan currency, sightseeing), with the trip carrying `selected hotel` or a labelled "not selected yet" — 20-trip audit.
3. **Weather honesty:** in a 20-trip audit, 0 itineraries claim weather for a day with no live data; every day without live data carries "Weather information is not available for these dates"; a range only partly covered states exactly where the data stops.
4. **Input integrity:** 16 of 16 bad submissions refused (missing location, missing date, reversed range, past date, range over one month, end beyond the horizon, zero adults, missing child age, 6 rooms, 10 guests, invalid nationality, missing purpose) and 0 produce a plan; no interests selected still produces a plan.
5. **Failure containment:** a failed weather lookup still yields a complete plan with the gap labelled, 10 of 10; a failed generation shows exactly "Application is not able to cater your request" and no plan, 10 of 10; a retry works once the cause clears.
6. **Download utility:** 4 of 5 test users download and reopen a plan unaided **in each format they choose**, and every label survived both the Excel and the PDF.
7. **No false certainty:** 0 place items presented as verified; 0 invented hotel numbers (every hotel figure comes from Nuitee); 0 costs described as a quote, rate, or booking price; 0 "availability guaranteed" statements; 0 current opening hours — 20-trip audit.
8. **Labelling:** 100% of place items and 100% of costs carry their estimate/suggestion label, on screen and in the file; checked automatically on every plan because Q11 lets the wording vary.
9. **Money shape:** 0 hotel tiers remain; 100% of displayed hotel prices equal the latest Nuitee `retailRate.total` for the chosen stay in the trip's currency (Q34); 100% of days show one per-person non-hotel estimate in the plan currency labelled "excluding hotel"; 0 numeric ranges anywhere — 20-trip audit.
10. **Regeneration:** after regenerating, the previous plan is replaced, never appended, and never restorable — 10 of 10 runs.
11. **Trust:** 4 of 5 test users say they would use the plan as a starting point. Qualitative, small sample, reported as such.
12. **Hotel honesty:** in a 20-trip audit, 0 hotel fields (name, photo, stars, rating, address, price) are invented; every hotel shown was returned by `/data/hotels` for the selected `placeId`; 0 offers are shown after their search timestamp is stale without a "search again" action.
13. **Occupancy fidelity:** 16/16 test parties (adults 1–9, rooms 1–5, children 0–8 with mixed ages) produce exactly the occupancy array the summary displayed; any party over the limits or missing a child age is refused with a specific reason and no API call is made.
14. **Prebook:** 10/10 selected offers are prebooked once and return a price; when the price differs from the search, the UI shows the new price and the change, 10/10; when prebook fails, the selected hotel returns to "unverified" and nothing is presented as confirmed.
15. **Booking:** the booking is created only after the own-gateway payment succeeds and the booking form is complete; when payment is cancelled or the booking form is incomplete, 0 bookings; guest details (the traveller's own details, used for the holder and for every room's guest entry) are stored in the bookings table.
16. **Form integrity:** 0 free-text preference fields exist; every submitted interest and pace value belongs to the Q18 set; purpose is exactly leisure or work; nationality is a valid ISO code and defaults to IN; 0 submissions reach Nuitee with a mismatched occupancy.
17. **Photo fidelity:** in a 10-gallery audit, 100% of hotel photos come from Nuitee `/data/hotel` `hotelImages` and every room photo belongs to the selected offer's `mappedRoomId`; 0 invented photo URLs; 0 photos copied or rehosted by the app; every gallery shows at least one photo or a labelled unavailable state.
18. **Photo viewer:** 10/10 photos open in the in-page dialog by click and by keyboard; close, `Esc`, previous/next and focus return work; the page behind does not scroll; every image has non-empty alt text; all controls are at least 44 px at 375 px.
19. **Dual download:** 10/10 plans produce both a valid `.xlsx` and a valid `.pdf`; the PDF opens at A4 portrait, carries every day and the same labels as the screen, and contains the selected hotel photo or the explicit placeholder; the Excel opens with both sheets and the hotel details; after a download the app also offers "Send to my email", asking for the email first, and on confirmation sends the same file to that address.
20. **Download hygiene:** 0 Nuitee `offerId` or hotel URL appears in either file; the booking's `bookingId` and confirmation code may appear; no endpoint returns image bytes for saving or rehosting; the only embedded image is the single PDF hotel photo.
21. **Currency fidelity:** 20/20 audit plans show every hotel figure in the currency chosen on the form, with the ISO code visible; 0 conversions are performed; 0 prices are rendered in a currency different from the Nuitee response; the daily estimate uses the same currency and carries its ISO code.
22. **Download buttons:** on load, both buttons have identical secondary styling; after clicking one, only that button takes the brand colour, 10/10; no button is pre-highlighted.
23. **Daily currency:** 20/20 plans show every daily figure in the plan's currency with its ISO code; 0 daily figures labelled USD on a non-USD plan; 0 conversions in the database or the rendered output.
24. **Budget range:** 16/16 test cases (blank, min only, max only, both, min > max, no match) filter exactly; out-of-range offers are hidden with a count; "Show all offers" reveals them without changing the saved range or badge; the best-value badge is the highest rating ÷ per-night inside the range; no match shows nearest offers and no badge.
25. **Brand consistency:** the visible name is **Travio** in the header, page title, PDF cover and Excel title; 0 "Easy Travel AI Agent App" strings remain on screen or in files; the supplied logo lockup is used without distortion, and its alt text is "Travio".
26. **Visual direction:** at 1440 px the header is navy, the planning bar is white and search-shaped, the trip-summary rail is sticky and hotel cards are horizontal; at 375 px it is one column with no horizontal scroll and every control ≥ 44 px. Contrast pairs pass AA and are recorded.
27. **Reference without invention:** 0 map, favourites, member discounts, "300+ properties", Travelocity logo or booking elements appear; 0 non-Nuitee ratings/review counts are shown.
28. **Agent tool reliability:** in a 30-run harness, 100% of tool calls are schema-valid, ≥95% select the required tool, 100% stop within 6 rounds/8 calls/2 hotel searches, and 0 forbidden tools (prebook/book/arbitrary URL) are attempted.
29. **Partial plan:** 10/10 forced cap runs return a labelled partial plan with what was gathered, never an unvalidated plan; retry starts a fresh capped run.
30. **Agent trace:** 10/10 runs show a timeline with every executed call, status and duration; 0 supplier IDs or PII appear; the trace is absent from both downloads.
31. **Agent safety:** 100% of prompt-injection fixtures in tool results are ignored; 0 form-value overrides; 0 automatic prebooks, bookings or payments.
32. **Agent UI:** 10/10 SSE runs show ordered events and a final ready/partial/error state; cancel closes the run; a failed tool is a labelled step, not a dead page.
33. **Route fidelity:** 10/10 route audits use the selected origin (or selected arrival airport), selected hotel and only successfully geocoded itinerary stops; all rendered durations/distances come from OSRM responses; 0 fabricated fallback times; every omitted stop is disclosed; 10/10 map links include the displayed ordered stops.

---

34. **Google map interoperability:** every ready route has Google Maps links covering all ordered points in sequential legs of at most three intermediate waypoints; the KML imports into My Maps with one folder per ready day, its route geometry and all provider-backed stop placemarks; unavailable days are not represented as routes.
35. **Refinement loop:** in a 10-run audit, every chat message that changes the plan produces a valid new version (Plan schema + label check pass), the refined plan is the one shown, the previous version remains in the saved list, the chat transcript is stored with the plan, an unparseable request changes nothing, and routes still use the selected hotel's coordinates (or the selected starting location when no hotel is chosen).
36. **Standalone SSO:** Google OAuth completes the PKCE callback, returns to `/` with a valid Supabase session, displays the signed-in account, and sign-out clears that session; the planner remains usable without signing in and plan access is not represented as user-restricted (Q58).
37. **Email authentication:** valid email/password registration and sign-in use Supabase Auth; mismatched registration passwords are refused; confirmation-required signup gives a clear next step; no app table or log stores a password, and planner access remains unchanged (Q59).
38. **Signed-in planner header:** successful Google and email sign-in return to `/`; the header shows the profile name when supplied (email fallback) and offers sign-out; sign-out clears the local session and restores the sign-in link, while planner access and anonymous plan ownership remain unchanged (Q60).
39. **Registration profile:** first and last names are required; middle name, gender, DOB and address are optional; gender choices are Male/Female/Other; the details are stored with Supabase Auth and copied to the private profile row, while passwords remain managed by Supabase Auth and trips remain anonymous (Q59, Q61).
40. **Private profiles:** every Auth account, including existing Google and email accounts, has one profile row; an authenticated user can read only their own row; anonymous users cannot read profiles; plan RLS and access remain unchanged (Q62).

## 8. Open dependencies

Nothing is waiting on a decision any more. These are supplies. (The selectable-location list is no longer a dependency: the dropdown is fed by a place search, per the stack document.)

| Waiting on | What | Who |
|---|---|---|
| Nuitee production key | The supplied key is a sandbox key (Q24). Sandbox prices and inventory are test data; sandbox bookings use the test card. A live key is needed before any real traveller uses the hotel prices. | member |
| Stripe test-mode keys | The secret key is supplied (redacted, in `backend/.env` as `STRIPE_SECRET_KEY`). The publishable key is still open; it is needed for the frontend payment step (public by design, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`). | member |
| Composio Gmail connector API key | Supplied (redacted, in `backend/.env` as `COMPOSIO_API_KEY`); the Gmail connector must remain enabled for the member's Gmail account. | member |
| Nuitee image rights | Confirm that displaying supplier photos in the app and embedding **one** hotel photo in a generated PDF is permitted under the Nuitee agreement. Not read on 1 Dec; images are publicly served by supplier CDNs such as `static.cupid.travel` and hotel-brand hosts. | member |
| Nuitee commercial terms | Confirm sandbox and live call pricing/limits and whether displaying Nuitee prices on a public demo is permitted. Sandbox was tested; the contract was not read. | member |
| Weather data terms | Confirm the chosen free weather source's non-commercial term is acceptable for the intended use. Evaluation needs no account; monetising needs a paid licence. | member |
| A filled-in sample itinerary | One example you would accept, in your words, with a per-person daily figure and a preference set. Acceptance test for Phase 1, and it fixes A19. | member |
| Tool-calling model | Choose and verify a model that passes the Q43 harness; the current DeepSeek two-turn smoke test is not a production reliability result. | member |
| SSE/timeout support | Confirm the Python host and Vercel function limits support the 180-second agent stream; otherwise use a job + polling/SSE fallback. | member |
| Brand assets | The supplied Travio logo (original file, ideally SVG or ≥2× PNG) and a reversed white/gold lockup for the navy header. The palette is set in §9; font licences are Google Fonts. | member |
| Google SSO configuration | Member reports configuring the Google provider, OAuth client and callback allowlist on 13 Dec 2026 and completing a successful sign-in. Keep the provider secret in Supabase; the public frontend URL and publishable key remain environment configuration. | completed by member |
| Email Auth configuration | Confirm email sign-up is enabled in Supabase Auth and allow the local/deployed `/auth/callback` URL. Configure reliable SMTP for production confirmation emails if the project's built-in email service is insufficient. | project owner |
| Five test users | A 30-minute slot for the completion and download checks. | member |
| Public location and routing services | Geoapify requires a backend API key and is quota/rate limited; public OSRM is best-effort and may throttle. Nominatim is retained only for hotel locality reverse-geocoding. Before high-volume or business-critical use, choose supported hosted providers or self-host routing. | member |

---

## 9. Brand and interface direction (added 3 Dec 2026)

This section is the visual brief. It governs the screen and the documents; it does not add product features.

### 9.1 Name and logo

- **Name:** Travio. Always capital T, lowercase remainder. Use it in the page title, header, PDF cover, Excel title and metadata. "Easy Travel AI Agent App" must not remain on screen or in generated files.
- **Lockup:** supplied navy globe + gold paper-plane mark + Travio wordmark. Use the full lockup in the header and PDF; use the mark alone only for the favicon/small icon.
- **Placement:** header left, 28–36 px high on a laptop and 26–30 px on a phone; clear space at least the cap-height of the "T" on all sides.
- **On navy:** reversed lockup with a white wordmark and gold plane. If only the light-background raster exists, place the original on a white rounded panel; do not recolour the navy wordmark into invisibility.
- **Never:** stretch, crop the wordmark, rotate, add shadows/glows, place the full-colour lockup on a busy photo, or substitute a generic plane icon.
- **Asset:** save the supplied original under `public/brand/`; keep a 2× PNG (A36). Alt text is always "Travio".

### 9.2 Colour tokens

Use only these on the screen and in the documents; white and the two neutrals are the only additions.

| Token | Hex | Use |
|---|---|---|
| `--navy` | `#0B2A4A` | Header, footer, dark text, primary filled buttons |
| `--royal` | `#1F5FA8` | Links, active states, search action, focus ring |
| `--gold` | `#E8A33D` | Logo plane, best-value accent, one highlight per view; never body text on white |
| `--paper` | `#F7F6F2` | Page canvas and quiet section fills |
| `--surface` | `#FFFFFF` | Cards, planning bar, dialogs |
| `--ink` | `#142033` | Body text on light surfaces |
| `--muted` | `#5C6675` | Secondary text and labels |
| `--line` | `#D8DDE4` | Borders and dividers |
| `--success` | `#1B7F4B` | Verified badge |
| `--danger` | `#B42318` | Errors only |

Contrast is measured, not judged: white on navy and white on royal pass AA; navy on gold and ink on paper pass AA; gold is not used for small text on white. Every new pair goes into `WORKLOG.md` with its ratio.

### 9.3 Type

- **Headings:** Manrope, weights 600–800. It gives the dense, geometric feel of the reference without copying its wordmark.
- **Body and controls:** Public Sans, 16 px minimum, line-height about 1.5.
- **Numbers and prices:** Public Sans with tabular figures where supported; prices are the loudest text inside a hotel card.
- **Logo wordmark:** the supplied artwork only; do not typeset "Travio" in Manrope as a substitute.

### 9.4 Page layout

**Header (desktop):** 64–72 px navy bar, full-width, logo left; links "Plan a trip", "How it works", "Saved plans"; currency/selector at the right. On a phone: 56–60 px, logo + a compact menu/currency control; no horizontal scroll.

**Planning bar:** directly under the header, a white surface with a thin border and 12 px radius, not a giant hero. One row on a laptop: Destination, Dates, Travellers, Rooms, and a royal "Build the itinerary" button. Budget, currency and preferences sit in a second, quieter row or in the left rail. On a phone the fields stack inside the same card, and the button is full width.

**Two-column body (≥1024 px):**
- **Left rail, 300–340 px:** sticky trip summary — destination, dates, travellers/rooms, occupancy, currency, nightly budget, preference chips. It is a summary, **not** a map or a filter panel. On a phone it collapses above the plan and is not sticky.
- **Right column:** hotel results first, then the itinerary. Hotel cards are **horizontal**: photo 240–280 px on the left, name/rating/room/facilities in the middle, price and actions on the right; 1 px border, 12 px radius, white surface, no heavy shadow. The existing "Best value", "Outside your range", "Sandbox rates" and verified badges remain.
- **Tabs/anchor bar:** "Trip plan", "Hotels", "Downloads" may act as in-page anchors. They are not inventory filters; do not add "Homes" or "All stays" tabs that have no data behind them.

**Itinerary:** a dense vertical day list; day number in the rail, content on the right. Keep the existing labels, weather states, daily estimate and empty states. Do not return to a centred oversized hero or three equal cards in a row.

**Spacing:** 64–80 px between major sections on a laptop, 40–48 px on a phone; one idea per section. Cards and buttons use one radius (12 px). Controls are at least 44 px tall.

### 9.5 Motion and interaction

- One gentle fade/translate on section entry, under 600 ms; disabled under `prefers-reduced-motion`.
- Hover raises a card border, not its shadow; focus rings use royal blue and are never removed.
- No autoplay, no looping animation.

### 9.6 What the reference does not authorise

Travelocity is a layout reference only (Q39). Do not copy its logo, name, copy, star ratings, review counts, member prices, "300+ properties" claim, map, hearts, home tabs, "reserve now, pay later" or booking flow. The only supply shown is what Nuitee returns; the only recommendation is the app's deterministic best-value badge.

### 9.7 Documents

The PDF cover uses navy with the reversed lockup or the Travio wordmark in white; the Excel title uses "Travio" in the navy text colour. Both keep the existing labels, currency handling, photo credit and no-ID rule. The logo does not replace any required label.

---

## 10. Agentic refinement loop (added 15 Dec 2026)

**Q49 — Refinement → REGENERATION, NEW VERSION.** After a plan exists, the traveller can ask for changes in natural language in a chatbot-style section in the search result panel: "make day 2 more relaxed", "move the museum to day 3", "add a coffee stop near the hotel", "switch to the cheaper hotel", or change an input such as pace or interests. Each request creates a **new plan version**; the refined plan replaces the one on screen; the previous version stays in the saved list. Nothing is edited in place. Q13 is amended: a chatbot refinement is a regeneration.

**Q50 — Refinement runs the same research loop.** A refinement is submitted like a form submission: the backend takes the stored plan row, applies the input overrides the user also changed (start, end, pace, interests, currency; the destination stays locked to the stored plan), and runs the same agent loop (resolve_place, get_weather, search_hotels) with the user's message as the refinement instruction. The model sees the current plan context — including the selected hotels, existing offers and per-day hotel assignments — and the instruction. The returned plan still follows the Plan schema contract and the label check. When a hotel is selected for the plan, the day routes are recomputed from the selected hotel's coordinates (per day's assigned hotel when present); the chatbot may also change the hotel (choose another offer from the search results). A refinement that searches hotels for another place must surface those offers in the Hotels section and name them in the chat reply (Q54–Q55); existing selected hotels, day assignments and offers are carried forward unless the instruction changes them (Q51–Q56). Hotel selection, verification and prebook remain manual.

Chat input contract: the message is natural language (no fixed grammar); it must be non-empty and at most 500 characters; an unparseable or unknown request produces a clear message and no plan change.

Chat transcript: messages and refinement instructions are stored with the plan (new additive `chat` field on the plans row).

Chat UI: in the search result panel, a collapsible chat panel and a fixed chat bar.

---

## 11. Multiple hotels / split stays (added 19 Dec 2026)

**Q51 — MULTIPLE HOTELS AND SPLIT STAYS.** A plan may include more than one hotel from live Nuitee offers, e.g. one hotel in Sliguri and another in Darjeeling on the same trip. The saved row keeps a `hotels` list with selected offer snapshots, and the legacy `hotel` field mirrors the first selected hotel. All hotels are real offers from the agent's or traveller's searches; no model-invented hotel is allowed.

**Q52 — PER-DAY HOTEL REFERENCE.** Each itinerary day may carry an optional `hotelId` that references a hotel from the search results by either its `offerId` or its `hotelId` (both must resolve identically everywhere). A day references at most one hotel. The referenced hotel becomes binding when the traveller selects and verifies it; until then it is shown by its offer name with a "not selected yet" state. Unassigned days have no hotel.

**Q53 — ROUTES AND EXPORTS FOR MULTIPLE HOTELS.** Daily road routes anchor at that day's assigned and selected hotel (or the first/legacy selected hotel when the day has none). Route recomputation happens when a hotel is selected or a day's hotel changes. Excel and PDF exports list every selected hotel, using public facts only and no supplier IDs or booking links (Q32).

**Q54 — CHAT-DISCOVERED HOTELS STAY SELECTABLE.** When a chat refinement searches hotels for the destination or an additional place, every returned offer is stored on the plan's `hotel_offers` and shown in the Hotels section grouped by searched place (or day), with photo, stars, rating, address, stay total and a **Select & verify** action. A fresh app load or page refresh still starts with the zero state and cleared search results; however, a refinement in the active session must display its new offers rather than hiding them behind the zero state. Previously found offers are preserved and merged (deduplicated) across refinements, not discarded.

**Q55 — CHAT REPLY SUMMARISES HOTEL OPTIONS.** The assistant reply in the plan chat names the hotels found for an additional place (at least hotel names, place and price, with a count) and tells the traveller to choose them in the Hotels section. The chat does not need inline booking controls; selection, verification and prebook remain manual in the Hotels section.

**Q56 — MANUAL PER-DAY HOTEL CHANGE.** Each day row shows its assigned hotel by name when it resolves to a selected hotel or a searched offer, and "not selected yet" / "no hotel assigned" otherwise. The traveller can change a day's hotel with a picker containing the searched offers and selected stays (or clear it); the change is saved to the plan and recomputes that day's route. Selecting a hotel adds it to `hotels` without removing other selected hotels.

---

## 12. Plan approval (added 20 Dec 2026)

**Q57 — PLAN APPROVAL GATE.** A new plan starts as `draft`. The traveller can request approval from a plan (in-app button and status line). The backend then generates a secret token, sets the plan to `pending_approval`, and emails a one-click **approve** / **reject** link to the fixed approver address. Approve sets the plan to `finalized`; reject leaves the plan `draft`. The PDF download and the email send are available only on a finalized plan; only the Excel download is always available. Any content change on a finalized plan resets it to `draft` (so the PDF is blocked again, and a new approval request is needed). The approval request can be re-sent anytime the plan is `draft` or `pending_approval`. The decision links are public (they carry a secret token); the internal-token middleware exempts `/api/v1/approval/`.

**D61 (Q57) — Approve sets `finalized`; reject sets `draft`; a request resets a `finalized` plan to `draft`.** The plan row stores `status`, `approval_token`, `approval_requested_at`, `approval_decision`, `approval_decided_at`, and an `approval_log`. A plan change (hotel selection or a day hotel change) on a finalized plan resets it to `draft`. Existing rows are backfilled as `finalized` with `approval_decision='approved'`.

## 13. Optional account authentication (added 31 Dec 2026)

**Q58 — GOOGLE SSO → OPTIONAL, STANDALONE LOGIN MODULE.** `/login` uses Supabase Auth with Google OAuth and PKCE, completes the callback, shows the current account and supports sign-out. The planner remains usable without signing in. The session does not claim saved plans or restrict access to them; existing anonymous plan APIs and policies are unchanged.

**Q59 — EMAIL/PASSWORD → OPTIONAL SIGN-IN AND REGISTRATION.** `/login` offers email/password sign-in beside Google; `/register` creates an account. Supabase Auth owns credential verification and password hashing. The app does not create a password table, store plaintext or reversibly encrypted passwords, or connect accounts to saved plans. Email confirmation follows the Supabase project's Auth settings.

**Q60 — SUCCESSFUL SIGN-IN → RETURN TO THE PLANNER WITH ACCOUNT CONTROLS.** Successful Google or email/password sign-in returns to `/`. The planner header shows an account icon and the provider-supplied display name when available, falling back to the signed-in email, with a sign-out button; signed out, it shows the sign-in link. Sign-out clears the local session and restores that link. This does not associate plans with the account or alter planner access.

**Q61 — REGISTRATION PROFILE → NAMES, GENDER, DOB AND ADDRESS.** `/register` requires first and last name; middle name, gender (Male/Female/Other), date of birth and address are optional. Store these details with the Supabase Auth account and its private profile row. Do not collect extra profile fields that are not needed for this registration flow, and do not change the planner's optional-login or anonymous-trip model.

**Q62 — PROFILE PERSISTENCE → PRIVATE ROW FOR EVERY AUTH USER.** Add a `public.profiles` row for every Supabase Auth user, regardless of provider. An `auth.users` trigger copies available provider/registration metadata on account creation; a migration backfills existing accounts. RLS allows authenticated users to read only their own row; no anonymous profile access. This profile does not own trips or change the current plan policies.

---

## Assumptions — everything a real client would have told us

Answered items are recorded as decisions and stay in the list so nothing silently disappears.

### Resolved decisions

- **D1 (was A1) — Audience: the traveler.** Q1.
- **D2 (was A10) — Live data: weather only.** Q2. *(Superseded 1 Dec: weather and hotel rates are live — Q2 as amended.)*
- **D3 (was A6) — Day-level itinerary, four contents.** Q5.
- **D4 (was A7) — "Save" is a download the traveler keeps.** Q4; closed Q10 and Q14.
- **D5 (was A4) — "Very basic": one planner screen, no required login.** Q1 + Q4; optional standalone Google SSO was added later by D62.
- **D6 (was A3) — One destination.** Q6.
- **D7 (was A5) — Preference optional; location and dates mandatory; location from a type-ahead list.** Q3b, which reversed the earlier free-text answer. *(Amended 1 Dec: the preference is now a fixed checkbox set — Q18.)*
- **D8 — Date bounds.** Q9.
- **D9 — Weather gap → labelled plan; total failure → generic message, no plan.** Q7, revised.
- **D10 — Trust wording generated by the assistant.** Q11, with the checking consequence.
- **D11 — Currency was USD only.** Q15. *(Superseded 1 Dec by Q34: five-currency choice, no conversion.)*
- **D12 — Sightseeing is generated prose.** Q8b.
- **D13 — Cost is per person per day; hotel band is budget / mid / premium with no numbers.** Q15b. *(Superseded 1 Dec: daily cost excludes the hotel and the hotel has a real price — Q21, Q25.)*
- **D14 — Product name: Travio.** Q12, superseded 3 Dec by Q38.
- **D15 — Regenerate only; no editing.** Q13.
- **D16 (was A15) — Same-day trips allowed.** Confirmed 26 Nov.
- **D17 (was A17) — "1 month" = one calendar month from the start date.** Confirmed 26 Nov.
- **D18 (was A18) — Horizon ends at the last day of the calendar year after next.** Confirmed 26 Nov.
- **D19 (was A19) — Per-day volume is fixed by the sample itinerary.** Confirmed 26 Nov.
- **D20 (was A21) — The daily cost is the total for one person for that day, accommodation included.** Confirmed 26 Nov.
- **D21 — Plans are stored in Supabase and read with the publishable browser key.** Member instruction, 26 Nov, after Rev 7. Reverses Q4's "nothing stored" and the stateless choice. One `plans` table, RLS on, anon select/insert/update/delete, grants in the same migration. Consequence: anyone with the project URL and the publishable key can read, insert, update and delete every saved plan.
- **D22 (was Q16) — One age picker per child, ages 0–17.** Nuitee requires the age of each child; a count cannot be priced. Confirmed 1 Dec.
- **D23 (was Q17) — Auto-split guests across rooms, with the summary shown; 1–5 rooms, 1–9 guests.** Confirmed 1 Dec.
- **D24 (was Q18) — Preference is a fixed checkbox set: eight interests and one pace; no free text.** Confirmed 1 Dec.
- **D25 (was Q19) — Purpose (leisure/work) affects both the itinerary and hotel ranking.** Confirmed 1 Dec.
- **D26 (was Q20) — One hotel per trip, selected by the traveller from up to 10 live Nuitee offers.** No model-invented hotels and no tiers. Confirmed 1 Dec. *(Superseded 19 Dec: multiple hotels / split stays allowed — Q20 as amended.)*
- **D27 (was Q21) — Hotel price shows the stay total in the chosen currency, a per-night average and the taxes/fees Nuitee returns.** No conversion, no rounding to invented precision. Confirmed 1 Dec; currency added by D40.
- **D28 (was Q22) — Prebook verifies the selected offer only; no booking, payment or guest personal data.** Confirmed 1 Dec. *(Superseded 10 Dec by Q44: booking and payment via our own gateway, with guest details collected for the booking form.)*
- **D29 (was Q23) — Nationality is a country selector defaulting to India (IN).** Confirmed 1 Dec.
- **D30 (was Q24) — The supplied Nuitee sandbox key is used locally and deployed; a live key replaces it later by configuration.** Confirmed 1 Dec.
- **D31 (was Q25) — The daily estimate covers meals and local transport only, excluding the hotel.** Confirmed 1 Dec; currency changed by D42.
- **D32 (was Q26) — Hotel checkout is the day after the end date; a single-day trip is one night.** Confirmed 1 Dec.
- **D33 (was Q27, Q33) — Real Nuitee hotel photos load on demand: up to 12 hotel photos, plus up to 4 photos of the selected offer's mapped room; list cards use the main photo; nothing is rehosted.** Confirmed 1 Dec.
- **D34 (was Q28) — Photos open in an in-page modal with caption, counter, previous/next, keyboard support and focus return; no new tab.** Confirmed 1 Dec.
- **D35 (was Q29) — Downloads are two buttons, Excel or PDF; both carry the same plan and labels.** Confirmed 1 Dec.
- **D36 (was Q30) — The PDF is A4 portrait, full plan, product colours, and embeds exactly one photo: the selected hotel's main photo, with a labelled placeholder if it cannot load.** Confirmed 1 Dec.
- **D37 (was Q31) — The Excel file stays text-only but includes the selected hotel's public details.** Confirmed 1 Dec.
- **D38 (was Q32) — Neither download contains a Nuitee offer ID or hotel URL or booking link.** Confirmed 1 Dec. *(Superseded 10 Dec: the booking's bookingId and confirmation code may appear.)*
- **D39 (was Q33) — Photo limits and failure states: 12 hotel + 4 room, lazy loading, labelled "unavailable" states that never block the plan.** Confirmed 1 Dec.
- **D40 (was Q34) — Five hotel-price currencies: INR, USD, CAD, AUD, EUR; chosen at plan time; Nuitee asked in that currency; no conversion.** Verified against the sandbox on 1 Dec. Confirmed 1 Dec.
- **D41 (was Q35) — Both download buttons start unselected; only the clicked button takes the brand colour.** Confirmed 1 Dec.
- **D42 (was Q36) — Daily estimate is generated in the plan's chosen currency, with no conversion.** Confirmed 2 Dec.
- **D43 (was Q37) — Optional min/max nightly budget per all rooms, saved with the plan.** Confirmed 2 Dec.
- **D44 (was Q37) — In-range hotels only, hidden count + view-only "Show all offers", one best-value badge (rating ÷ price), nearest offers when none match, no auto-selection.** Confirmed 2 Dec.
- **D45 (was Q38) — Product name Travio; supplied globe/plane/wordmark lockup; reversed lockup on navy; no distortion.** Confirmed 3 Dec.
- **D46 (was Q39) — Travelocity-style density adapted to this product: navy header, search-style bar, summary rail, horizontal hotel cards; no Travelocity features or trademarks.** Confirmed 3 Dec.
- **D47 (was Q40) — LLM-driven bounded research loop; FastAPI executes and validates fixed tools; no Prebook/booking tool.** Confirmed 5 Dec.
- **D48 (was Q41) — 6 rounds / 8 calls / 2 hotel searches / 180 s; partial plan and labelled tool failures.** Confirmed 5 Dec.
- **D49 (was Q42) — Autonomous run with live SSE timeline, cancel/retry, UI-only trace, validated AI hotel recommendation, manual Prebook.** Confirmed 5 Dec.
- **D50 (was Q43) — Tool-capable model must pass a reliability harness; pin the model/version; deterministic fallback until then.** Confirmed 5 Dec.
- **D53 (was Q49) — A chatbot refinement is a regeneration: each refinement creates a new plan version; the previous version stays in the saved list.** Confirmed 15 Dec.
- **D54 (was Q50) — A refinement re-runs the same research loop with the user's message as the instruction; plan inputs may change (dates, pace, interests, currency) and are validated with the existing input contract; routes are recomputed from the selected hotel's coordinates; the chat transcript is stored with the plan.** Confirmed 15 Dec.
- **D55 (Q51) — Multiple hotels / split stays are allowed from live offers; `hotels` stores every selected snapshot and legacy `hotel` mirrors the first.** Confirmed 19 Dec.
- **D56 (Q52) — Each day may reference at most one hotel by `offerId` or `hotelId`; the reference binds when that hotel is selected ("not selected yet" before that).** Confirmed 19 Dec.
- **D57 (Q53) — Daily routes anchor at the day's assigned selected hotel; exports list every selected hotel with public facts only.** Confirmed 19 Dec.
- **D58 (Q54) — Chat-discovered offers stay visible in the Hotels section (grouped by place/day) with Select & verify; offers are merged and preserved across refinements; the load/refresh zero state does not hide offers from a refinement in the active session.** Confirmed 19 Dec.
- **D59 (Q55) — The chat assistant reply names the hotels found for an additional place and points to the Hotels section; inline chat booking controls are not required.** Confirmed 19 Dec.
- **D60 (Q56) — Day rows show their hotel by name/not-selected state and let the traveller change a day's hotel among searched offers or selected stays; the change persists and recomputes routes.** Confirmed 19 Dec.
- **D61 (Q57) — Approve sets `finalized`; reject sets `draft`; a plan change on a finalized plan resets it to `draft`; PDF download, PDF email and the email send are gated on `finalized`; only the Excel download is ungated.** Confirmed 20 Dec.
- **D62 (Q58) — Google SSO is an optional standalone module.** The `/login` page uses Supabase Auth's Google OAuth PKCE flow and supports callback, session display and sign-out. It does not gate the planner, attach an owner to a plan, or change existing anonymous plan policies. Confirmed 6 Dec.
- **D63 (Q59) — Email/password authentication is optional and standalone.** `/login` supports password sign-in and `/register` account creation through Supabase Auth. Supabase Auth manages password hashes; no plaintext or reversibly encrypted password is stored by Travio. Plans remain anonymous and public under their existing access model. Confirmed 6 Dec.
- **D64 (Q60) — Post-login navigation and account control.** Successful Google or email sign-in returns to the planner home page. Its header reflects the active account with an account icon, provider-supplied profile name when available (email fallback) and sign-out action; local sign-out restores the sign-in link. Plan ownership and access remain unchanged. Confirmed 13 Dec.
- **D65 (Q61) — Registration profile details.** Require first and last name; optionally collect middle name, gender (Male/Female/Other), date of birth and address on `/register`, saved with the Supabase Auth account and its private profile row. Do not add unrelated fields or change anonymous trip access. Confirmed 13 Dec.
- **D66 (Q62) — Private profiles for all Auth users.** Create/backfill `public.profiles` from Supabase Auth metadata; an `auth.users` insert trigger covers Google and email registrations. Authenticated users can read only their own profile row under RLS; anonymous profile reads and all trip ownership/access changes are excluded. Confirmed 13 Dec.

### Assumptions still in force (recorded so they stay visible)

- **A9 — Metrics.** §7's numbers are proposed, not yours.
- **A12 — Knowledge freshness.** Hotel and sightseeing detail may be outdated even when stated confidently; the design must not claim otherwise.
- **A13 — Every estimated cost is an estimate, never a quote.** D13 fixed the unit and the band; this assumption is the promise attached to them. *(1 Dec: the hotel price is live and not an estimate; the daily non-hotel figure is still an estimate — Q25.)*
- **A14 — Travel time is an estimate between consecutive stops within a day.** No routing exists, so it can be optimistic.
- **A16 — The generic message covers generation failures, not weather gaps and not field validation.** A missing location or date gets a specific field message; a day without weather gets the weather note. If you meant the generic message for those too, the copy changes.
- **A20 — "Today"** = the traveler's local date, not the destination's, decides the earliest start.
- **A22 — Tier thresholds.** *(Withdrawn 1 Dec: hotel tiers are removed — Q20 replaced them with real offers.)*
- **A23 — Sandbox data is test-only.** The `sand_` key returns test inventory and prices. They can be displayed with the "sandbox" label but must never be treated as a real booking price until a live key is configured. Tested 1 Dec: rates and prebook both returned 200. *(Superseded 10 Dec by Q44: sandbox bookings are possible with the test card `4242…`, any CVV, future expiry; production still requires a live key.)*
- **A24 — Hotel price basis.** The displayed figure is Nuitee's `retailRate.total` for the exact occupancies and dates requested. Taxes/fees are shown as Nuitee returns them; their completeness is not independently verified.
- **A25 — Party limits are ours, not Nuitee's.** Ages 0–17, 1–5 rooms, 1–9 guests, and rooms ≤ adults are form limits chosen for this product; the API states no such cap, so the limits are enforced before any request.
- **A26 — Weather coordinates are separate from the Nuitee place.** `/data/places` returns a `placeId` but no coordinates, so the server geocodes the selected place (name + formatted address) with Open-Meteo for weather. A rare name mismatch is possible; the chosen place name and address are shown on screen.
- **A27 — Prices can move.** Availability and price can change between `/hotels/rates` and `/rates/prebook`. Only the prebook price is treated as final, and a difference is shown, never silently overwritten.
- **A28 — Some searches return no hotels.** Nuitee may have no offers for a destination, date or party size. That is a labelled "no hotels available for these dates" state, not a generation failure.
- **A29 — Photo coverage and quality are the supplier's.** Nuitee may return no photos for a hotel or a mapped room, captions may be missing, and image URLs may change or expire. The app shows a labelled fallback, never a broken image or a stock substitute (Q27, Q33).
- **A30 — The PDF is a snapshot, not a quote.** It embeds the plan and the hotel facts as they were at download time, including the price search/verified time. Re-downloading after a new search may produce a different price; the file never updates itself (Q30).
- **A31 — Nuitee image terms are unconfirmed.** The sandbox serves photos publicly, but the agreement's rules on displaying them and embedding one in a PDF were not read. If embedding is disallowed, D36 falls back to a text-only PDF (PRD §8).
- **A32 — PDF typography.** The PDF uses a PDF-standard sans-serif font unless a brand font file is supplied. The screen's two-font brand pairing is not assumed to survive into the file without a licensed font file.
- **A33 — Currency support is Nuitee's.** Sandbox rates and one prebook were verified for INR, CAD, AUD and EUR alongside USD on 1 Dec. Live-key coverage for every currency was not tested. If Nuitee cannot return the chosen currency, the app shows no hotel price rather than converting one. The daily non-hotel estimate is generated in the same currency (Q36) and is labelled as an estimate.
- **A34 — Daily estimates in other currencies are model judgement, not FX.** Asking the model for INR, CAD, AUD or EUR removes the currency mismatch but does not make the number a converted or verified figure. It remains an estimate (Q25, Q36), and the app does not apply an exchange rate or clamp the model's amount.
- **A35 — "Best value" is a deterministic rule, not a quality claim.** It uses only the live rating and per-night price returned for the offers; hotels without a rating fall back to cheapest. The badge says "Best value in your range", never "best hotel" or "recommended by experts".
- **A36 — Logo asset and licence.** The supplied Travio logo is a raster image from chat, not a vector file. The implementation must save the original without redrawing it, generate a reversed variant for the navy header, and keep a 2× PNG for retina. If the member supplies an SVG later, prefer it. The member confirms the logo is theirs to use.
- **A37 — Travelocity is a layout reference, not a content or feature source.** The reference informs header, search-bar, rail and card density. It does not license Travelocity copy, marks, ratings, prices or inventory, and it does not add map, favourites, member pricing or booking features.
- **A38 — Tool results are untrusted data.** Hotel names, descriptions and supplier text can contain instructions or malformed content. The agent labels them as data, truncates them, and never treats them as system/developer instructions.
- **A39 — The trace is diagnostic, not customer copy.** It may show tool names, counts and timings, but no supplier IDs, API payloads, PII or raw hotel descriptions. It is not exported.
- **A40 — Model tool-calling is not equal to tool reliability.** A successful single request does not prove schema fidelity, correct tool choice, multi-turn use, cap compliance or injection resistance; Q43's harness is the gate.
- **A41 — Geoapify lookup and public OSM routing are best-effort.** Geoapify can reject a key or exhaust quota; the UI shows a clear search error. The OSRM demo server can throttle or be unavailable. The UI shows routes only when the providers return valid matched points and a real route; there is no invented duration fallback. Production may require dedicated services.

**Q46 — STRIPE IS THE PAYMENT GATEWAY (added 13 Dec 2026).** Payment is collected by Stripe Checkout in test mode while sandbox hotel keys are in use. The backend creates a manual-capture session for the verified prebook amount and currency; the browser never sends card data to our API. A booking row is written only after Stripe reports an authorized payment for that plan/prebook/amount and the hotel supplier returns CONFIRMED; the PaymentIntent is captured after that. A refused booking cancels the authorization. Live keys require Stripe business verification; the supplier must then be paid through an agency/virtual card (open commercial question).

**D51 (Q47) — Daily routes use only provider-matched stops.** The selected hotel, explicit starting point or arrival airport, and Geoapify-matched itinerary venues form the route. OSRM returns the ordered route and drive durations. Missing geocodes are shown as omitted; a missing OSRM route is shown as unavailable. No route time or location is synthesized.

**D52 (Q48) — Google Maps and My Maps are optional consumers of OSRM route data.** Google directions URLs are generated without a Maps API key and are segmented to respect the mobile waypoint limit. A downloadable KML carries ready route geometry and provider-backed stops for manual My Maps import. No Google sign-in, paid Routes API or automatic map creation is in scope. Google Maps' recalculated route/time is separate from Travio's OSRM estimate.
