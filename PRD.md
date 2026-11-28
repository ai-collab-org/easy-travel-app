# PRD — Easy Travel AI Agent App

**Status: DRAFT** · Owner: member · Written: 26 November 2026 · Rev 7 (all flagged assumptions confirmed — no decisions outstanding)

This document answers exactly one question: **what are we building, and for whom.** It does not answer how.

> **Amendment, 26 Nov 2026 (after the build instruction).** The member asked for the plan to be kept in Supabase so it is still on screen after a refresh, using the publishable browser key. That reverses Q4's "download only, nothing stored" and the stateless decision the tech stack called the most expensive to reverse. Everything else here stands. Recorded as **D21**; §2 Q4 and §5 are annotated, and §4 item 9 now includes the stored copy.

> **Read §2 first.** Every question is decided, and the five flag-points you were asked to confirm are confirmed: **A15** (a single-day trip is allowed), **A17** ("1 month" = one calendar month from the start date), **A18** (the horizon ends at the last day of the calendar year after next), **A19** (per-day volume is fixed by the sample itinerary), **A21** (the daily figure is for one person, accommodation included). What is left is supply, not decision — §8.

**A note on wording.** Your idea is quoted verbatim in §1, including the product words inside it. Outside quotation marks this document names no technology. One exception: the product name you chose (Q12) contains a word that is also a technology term; it is used only as the name.

**Decided:** Q1 traveler · Q2 weather-only live data · Q3b type-ahead location; only location and dates mandatory · Q4 download only · Q5 day-by-day with hotels, meals, travel time, estimated costs · Q6 one destination · Q7 weather gap → plan continues with a note; total generation failure → generic error, no plan · Q8/8b hotel name/area/price band; sightseeing as generated prose · Q9 current-to-future dates, ≤ 1 month, ≤ next 2 years · Q11 wording chosen by the assistant · Q12 product name **Easy Travel AI Agent App** · Q13 regenerate only · Q15 USD · Q15b cost per person per day; hotel band is budget / mid / premium, no numbers.
**Nothing is open.** Every question and every flagged assumption is confirmed. What remains is supply: a sample itinerary (which fixes the per-day volume, A19) and, only if this is shown outside, brand assets.

---

## 1. What was said, and what it means for the build

**"Travel Assitant Agent"** *(the name you first wrote)*
**Decided (Q12): the product is called Easy Travel AI Agent App.** Cost of the name: "Agent" still promises it acts on your behalf, while the product only produces a plan — so the first thing a user expects is a booking they will not get. The word "Easy" raises the bar on the first screen: any friction at all contradicts the name. Spelling is now fixed, so it can appear in public.

**"call tools to get some info like weather, local sightseeing and hotels might be from google"**
**Decided (Q2): only weather is live.** Hotels and sightseeing come from the assistant's knowledge. Cost: the app cannot verify a hotel, a price, or an opening time, so every place claim is a suggestion — and Q11 hands the wording of that warning to the assistant, so it must be checked rather than trusted.

**"(tool call only to weather app)"**
This contradicted the sentence before it. **Decided (Q2): this parenthesis rules.** Cost: one integration, and a freshness risk no integration can fix (A12).

**"think and generate itinerary (LLM only no external tool call)"**
Generation reasons over what was gathered plus what it knows. **With Q5 and Q15b, that includes the costs**: money is generated too — no price feed. Cost: every figure is an estimate, and the only structured money is a tier band, not a number.

**"save in excel file (save the suggestion by agent)"**
**Decided (Q4): the traveler downloads the plan** and, per the 26 Nov amendment, it is also saved so it survives a refresh. No operator log, no account. Cost: one button, one file per plan, and a saved list that anyone holding the publishable key could read or delete.

**"save the suggestion by agent"**
The word "agent" hinted an operator record. **Q1 and Q4 settle it against that reading.** No operator view exists.

**"take inputs like date range and location and preference"**
**Decided (Q3b, Q9): location from a type-ahead list, dates from a picker, only those two mandatory.** Cost: no misspellings and no unresolvable places, so that failure disappears — but it depends on a place-search source behind the dropdown. The stack that follows supplies one, so no hand-maintained list is needed. Dates are bounded to current-or-future, at most a calendar month, at most two calendar years ahead. Preference is optional, so the app must produce a good plan with none at all.

**"generate a travel itinirary for the user"**
**Decided (Q5, Q8b, Q15b): day by day only**, with a hotel suggestion (name, area, tier band), meals, travel time, an estimated cost **per person per day**, and sightseeing as generated prose. Cost: five things per day, three of them estimates, plus free-form text that must still avoid prices, availability, and current opening times.

**"for the user"**
**Decided (Q1): a traveler planning their own trip.** No accounts, one screen, one person's plan.

**"A very basic working app"**
"Basic" is the fence: one screen, one trip, no accounts (A4). "Working" means the whole path runs end to end and has been proven.

---

## 2. Check these first

All questions are answered. Each decision is recorded with what it removed from the build and what it promised the traveler.

**Q1 — Audience → THE TRAVELER.** No login, no client records, one screen; the downloaded file is theirs.

**Q2 — Live sources → WEATHER ONLY.** No verified hotels, no availability, no live prices, no current hours; all place items are suggestions; knowledge has a cutoff (A12).

**Q3b — Inputs → LOCATION FROM A TYPE-AHEAD LIST; ONLY LOCATION AND DATES MANDATORY.** *(Superseded Q3's free text.)* No unresolvable locations; preference optional; the dropdown is fed by a place search, so no hand-maintained list is required.

**Q4 — Save → DOWNLOAD, AND NOW ALSO STORED.** *(Superseded by the 26 Nov amendment.)* The plan is downloaded and also saved in Supabase so it survives a refresh. There is still no account: every saved plan is anonymous. Q10 closes as "the traveller only" for the download; the saved list is a new, anonymous history.

**Q5 — Itinerary → DAY BY DAY, WITH HOTELS, MEALS, TRAVEL TIME, ESTIMATED COSTS.** No hourly timetable; travel time and costs are estimates.

**Q6 — One destination.** No multi-city.

**Q7 — Failure → A WEATHER GAP NEVER BLOCKS A PLAN; ONLY A TOTAL FAILURE DOES.** *(Revised from "generic error, no plan".)* Two different cases, two different behaviours:
- **Weather unavailable** — the dates fall outside the live forecast window, or the lookup fails — **the itinerary is still generated**, and the missing weather is stated plainly: "Weather information is not available for these dates." The gap is never filled with invented weather, and if only part of the range has weather, the point where it stops is stated.
- **The plan itself cannot be produced** (the generator fails or returns something unusable) — the app shows "Application is not able to cater your request" and no plan.
Field validation for the two mandatory inputs stays specific (A16). Consequence, and a good one: the app works for any date in Q9's window, at the cost of a visible gap in weather coverage. The gap is now a first-class state to design and test, not an error path.

**Q8 / Q8b — Hotels: name, area, price band. Sightseeing: generated prose.** Availability not needed. Forbidden for both: verified price, availability, "open now", current opening hours.

**Q9 — Dates: current or future only, range ≤ 1 month, no further than the next 2 years.** Edges confirmed: a single-day trip is allowed; "1 month" means no longer than one calendar month from the start date; the horizon ends at the last day of the calendar year after next (A15, A17, A18).

**Q11 — Trust wording chosen by the assistant.** Recorded as given. Consequence: wording varies per plan, so "every cost is labelled an estimate" is a property we must **check on every output**, not one guaranteed by design. If you ever want the warnings fixed and only the prose generated, that is a small change — the only place this document pushes back.

**Q12 — Name → EASY TRAVEL AI AGENT APP.** Fixed spelling, usable in public. Consequence: "Agent" over-promises action; "Easy" sets a high bar for the first screen.

**Q13 — Regeneration → REGENERATE ONLY, NO EDITING.** The traveller changes inputs and generates again; the new plan becomes the one on screen. *(After the 26 Nov amendment, the previous plan is no longer destroyed: it stays in the saved list.)* Nothing can be edited.

**Q15 — USD only.** One currency, no conversion.

**Q15b — Cost per person per day; hotel band is budget / mid / premium, no numbers.** Consequences: every day carries one USD estimate per person; the hotel is never shown with a numeric price, so the daily figure is the only number the traveler sees. The figure is confirmed to be the total for one person for that day, **accommodation included** (A21), so the label under it must say so. One risk remains: "budget / mid / premium" has no stated thresholds, so "mid" is relative and unverifiable (A22).

---

## 3. Who this is for

**Primary: the leisure traveler planning one trip for themselves.**

- **What they are trying to get done:** turn a vague idea — "five days in Lisbon in March, I like food and walking" — into a day-by-day plan with places, meals, travel time, and a rough per-person USD cost, they trust enough to use.
- **What they bring:** a destination from a list, dates from a picker, optionally a preference.
- **What they fear:** the same ten attractions everyone gets; a plan that ignores weather; wasted days; a hotel priced differently from its band; an estimate read as a quote; and — after Q13 — regenerating and losing the plan they preferred.
- **What success feels like:** they read the plan once, think "yes, I'd do that", and download it.
- **Why they would abandon:** a dead end at "Application is not able to cater your request" when generation itself fails (Q7); a plan that quietly implies weather it does not have; or any moment where the app sounds certain about what it cannot know. A clearly labelled weather gap is acceptable to them; a silent or invented one is not.

**Secondary — the first-time viewer in a demo.** One clean run decides their view; hence §7 measures a complete run.

**Not an audience:** a travel professional producing client plans (Q1); anyone browsing past plans (Q4).

---

## 4. Scope, locked

**In scope:**

1. One screen with a location type-ahead, a date picker, and an optional preference field.
2. Validation refusing a submission missing location or dates, with a specific reason for each; the preference is never required; dates outside Q9's window are refused.
3. A live weather lookup for the selected location and every date inside the live forecast window — **the only live lookup (Q2)**. Dates beyond it are a labelled gap (Q7), not an error.
4. A day-by-day itinerary from the inputs plus whatever weather is available, using the assistant's knowledge for everything else. Each day carries: hotel (name, area, budget/mid/premium), meals, travel time, one estimated **USD cost per person for that day, accommodation included**, and generated sightseeing prose.
5. Regenerate: change inputs, generate again, new plan replaces the shown one. No editing.
6. Every cost labelled an estimate; the hotel shown as a tier only, never a number.
7. Confidence labels for place items and costs, in assistant-chosen wording, verified on every plan.
8. "Application is not able to cater your request" with no plan only when the itinerary cannot be generated at all; a day without weather never triggers it, and instead carries "Weather information is not available for these dates" (Q7).
9. A download button producing one file per plan, with the same itinerary and labels as the screen, plus a saved copy so the plan is still there after a refresh (26 Nov amendment).
10. Works on a phone, one column.

**Rules confirmed and now locked:**
- A single-day range is allowed. The maximum is one calendar month from the start date. The horizon ends at the last day of the calendar year after next (A15, A17, A18).
- The per-day number of suggestions is whatever the sample itinerary shows (A19). Until that sample exists, the day's length is not fixed.
- The daily USD figure is the total for one person for that day, accommodation included, and the label says so (A21).

Nothing here is expanded beyond what the idea and your answers state.

---

## 5. Not building, and why

This is the list to read back to the client.

| Not building | Why |
|---|---|
| Booking, reservations, payments | The idea generates a plan; it does not transact. |
| Live hotel, sightseeing, price or routing lookups | **Q2: weather only.** |
| Availability checks | Not needed (Q8); impossible without a live source (Q2). |
| Verified prices, quotes, live rates | Costs are estimates by construction; the hotel band carries no number at all (Q15b). |
| Numeric hotel price ranges or band thresholds | **Q15b: tiers only, no numbers.** |
| Current opening hours or "open now" | Knowledge has a cutoff (A12). |
| Maps, routing, measured travel time | Travel time is an estimate (Q5 + Q2). |
| Multi-destination or multi-city trips | **Q6.** |
| Free-typed locations | **Q3b.** |
| Specific diagnostics on failure | **Q7:** one generic message when generation fails. A weather gap is labelled instead, not treated as a failure. |
| Long-range or historical weather | The live source forecasts a limited window. Days outside it are marked unavailable (Q7) rather than guessed or sourced separately. |
| Editing the itinerary after it is generated | **Q13: regenerate only.** |
| Keeping the previous plan when regenerating | Regenerating no longer destroys it: the previous plan stays in the saved list (26 Nov amendment). Nothing can be edited. |
| Accounts, login | Q1. Plans are saved anonymously; there is no identity and no way to claim a plan. |
| Sharing or collaboration | Not in the idea. |
| Visa, entry, safety, insurance, medical advice | Regulated and high-liability. |
| Real-time alerts or re-planning during the trip | A different product. |
| Native mobile apps | One responsive screen. |
| Email or calendar delivery | Not stated. |
| Currency conversion | **Q15: USD only.** |
| Operator dashboard or stored records | Q1 + Q4. |

---

## 6. Phasing

**Phase 0 — Setup (blocking).** The sample itinerary, which is both the acceptance test and the definition of per-day volume (A19). The place search comes from the chosen stack, so there is no list to maintain. No decisions are outstanding.

**Phase 1 — One trip, one itinerary.** The form (type-ahead, bounded date picker, optional preference), validation, the live weather lookup, the labelled weather-gap path, and the full day-by-day itinerary with hotel tier, meals, travel time, per-person USD estimate, and sightseeing prose, labelled and shown. Submitting again regenerates and replaces. Prove it end to end on one real trip.

**Phase 2 — Take it with you.** The download: one file per plan, repeating every label.

**Phase 3 — Trust and polish.** The labelled weather gap and the generic failure path (Q7), label checks on every plan (Q11), the "regenerate replaces your plan" note (Q13), empty states, phone layout, final look.

No Phase 4. Every requested feature is in Phases 1–3.

**Gate:** don't polish before Phase 1 has been run end to end and its output read.

---

## 7. Success metrics

Numbers are **proposed targets** (A9) until confirmed.

1. **Completion:** 9 of 10 first-time users go from empty form to a full itinerary in one sitting; median under 5 minutes.
2. **Coverage:** 100% of itineraries cover every date in the range, and every day carries all five contents (hotel tier, meals, travel time, per-person USD estimate, sightseeing) — 20-trip audit.
3. **Weather honesty:** in a 20-trip audit, 0 itineraries claim weather for a day with no live data; every day without live data carries "Weather information is not available for these dates"; a range only partly covered states exactly where the data stops.
4. **Input integrity:** 16 of 16 bad submissions refused (missing location, missing date, reversed range, past date, range over one month, end beyond the horizon) and 0 produce a plan; an empty preference still produces a plan.
5. **Failure containment:** a failed weather lookup still yields a complete plan with the gap labelled, 10 of 10; a failed generation shows exactly "Application is not able to cater your request" and no plan, 10 of 10; a retry works once the cause clears.
6. **Download utility:** 4 of 5 test users download and reopen a plan unaided, and every label survived the file.
7. **No false certainty:** 0 place items presented as verified; 0 numbers attached to a hotel; 0 costs described as a quote, rate, or booking price; 0 current opening hours or availability statements — 20-trip audit.
8. **Labelling:** 100% of place items and 100% of costs carry their estimate/suggestion label, on screen and in the file; checked automatically on every plan because Q11 lets the wording vary.
9. **Money shape:** 100% of hotels show exactly one of budget / mid / premium; 100% of days show exactly one per-person USD figure; 0 numeric ranges anywhere — 20-trip audit.
10. **Regeneration:** after regenerating, the previous plan is replaced, never appended, and never restorable — 10 of 10 runs.
11. **Trust:** 4 of 5 test users say they would use the plan as a starting point. Qualitative, small sample, reported as such.

---

## 8. Open dependencies

Nothing is waiting on a decision any more. These are supplies. (The selectable-location list is no longer a dependency: the dropdown is fed by a place search, per the stack document.)

| Waiting on | What | Who |
|---|---|---|
| Weather data terms | Confirm the chosen free weather source's non-commercial term is acceptable for the intended use. Evaluation needs no account; monetising needs a paid licence. | member |
| A filled-in sample itinerary | One example you would accept, in your words, with a per-person USD figure and a tier band. Acceptance test for Phase 1, and it fixes A19. | member |
| Brand assets | Palette and logo, only if this is shown to anyone outside. | member |
| Five test users | A 30-minute slot for the completion and download checks. | member |

---

## Assumptions — everything a real client would have told us

Answered items are recorded as decisions and stay in the list so nothing silently disappears.

### Resolved decisions

- **D1 (was A1) — Audience: the traveler.** Q1.
- **D2 (was A10) — Live data: weather only.** Q2.
- **D3 (was A6) — Day-level itinerary, four contents.** Q5.
- **D4 (was A7) — "Save" is a download the traveler keeps.** Q4; closed Q10 and Q14.
- **D5 (was A4) — "Very basic": no accounts, one screen.** Q1 + Q4.
- **D6 (was A3) — One destination.** Q6.
- **D7 (was A5) — Preference optional; location and dates mandatory; location from a type-ahead list.** Q3b, which reversed the earlier free-text answer.
- **D8 — Date bounds.** Q9.
- **D9 — Weather gap → labelled plan; total failure → generic message, no plan.** Q7, revised.
- **D10 — Trust wording generated by the assistant.** Q11, with the checking consequence.
- **D11 — Currency is USD.** Q15.
- **D12 — Sightseeing is generated prose.** Q8b.
- **D13 — Cost is per person per day; hotel band is budget / mid / premium with no numbers.** Q15b.
- **D14 — Product name: Easy Travel AI Agent App.** Q12.
- **D15 — Regenerate only; no editing.** Q13.
- **D16 (was A15) — Same-day trips allowed.** Confirmed 26 Nov.
- **D17 (was A17) — "1 month" = one calendar month from the start date.** Confirmed 26 Nov.
- **D18 (was A18) — Horizon ends at the last day of the calendar year after next.** Confirmed 26 Nov.
- **D19 (was A19) — Per-day volume is fixed by the sample itinerary.** Confirmed 26 Nov.
- **D20 (was A21) — The daily cost is the total for one person for that day, accommodation included.** Confirmed 26 Nov.
- **D21 — Plans are stored in Supabase and read with the publishable browser key.** Member instruction, 26 Nov, after Rev 7. Reverses Q4's "nothing stored" and the stateless choice. One `plans` table, RLS on, anon select/insert/update/delete, grants in the same migration. Consequence: anyone with the project URL and the publishable key can read, insert, update and delete every saved plan.

### Assumptions still in force (recorded so they stay visible)

- **A9 — Metrics.** §7's numbers are proposed, not yours.
- **A12 — Knowledge freshness.** Hotel and sightseeing detail may be outdated even when stated confidently; the design must not claim otherwise.
- **A13 — Every cost is an estimate, never a quote.** D13 fixed the unit and the band; this assumption is the promise attached to them.
- **A14 — Travel time is an estimate between consecutive stops within a day.** No routing exists, so it can be optimistic.
- **A16 — The generic message covers generation failures, not weather gaps and not field validation.** A missing location or date gets a specific field message; a day without weather gets the weather note. If you meant the generic message for those too, the copy changes.
- **A20 — "Today"** = the traveler's local date, not the destination's, decides the earliest start.
- **A22 — Tier thresholds.** "Budget / mid / premium" has no stated definition and, per Q15b, no numbers, so the words are relative and cannot be verified. I assumed we do not define them and the assistant chooses; if you want them defined in words, that is a small addition.
