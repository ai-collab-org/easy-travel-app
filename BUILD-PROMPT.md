# Build prompt — Easy Travel AI Agent App

> Paste this into a build agent working in this repo. It assumes `PRD.md` (Rev 7), `TECH-STACK.md` and `IMPLEMENTATION-PLAN.md` are present.

---

Read `PRD.md`, then `TECH-STACK.md`, then `IMPLEMENTATION-PLAN.md`, in that order. Those three are the brief. Where this prompt and a document disagree, the document wins and you say which one you followed.

Build a working web app that takes a place and a date range from the user and returns a travel itinerary they can download as an Excel file.

**What the app does**

- **Input:** a place chosen from a type-ahead list (selection only, never free text), a date range from a picker, and an optional preference. Only the place and the dates are required.
- **Output:** a day-by-day itinerary. Each day carries a hotel suggestion (name, area, and a budget / mid / premium band only — never a price), meals, travel time, one estimated USD cost per person for that day with accommodation included, and generated sightseeing suggestions.
- **Weather is the only live lookup.** When it is unavailable for a date — because the date is beyond the live forecast window, or the lookup fails — still generate the plan and show "Weather information is not available for these dates" on that day. If the range is only partly covered, state the date where the data stops. A weather failure must never become an error screen.
- **Everything else is the assistant's own knowledge.** No live hotels, no availability, no verified or quoted prices, no current opening hours. Nothing is booked.
- **Download:** one button produces a real `.xlsx` — an itinerary sheet plus a notes sheet carrying the labels and the weather attribution.
- **Failure:** only when the plan itself cannot be generated, show exactly "Application is not able to cater your request" and no plan.
- **No accounts, nothing stored.** Regenerating replaces the plan on screen; the download is the only copy.

Use Next.js (App Router) with TypeScript and Tailwind, one main screen, clean design, deployed on Vercel so the same code goes live later without a rewrite. There is no mock dataset to seed: the itinerary is generated. The one piece of sample data is the hand-written itinerary that Step 3 renders before the model is wired — that is the "realistic demo data" for this app, and it comes from the sample itinerary (A19); if that sample has not been supplied, use the provisional day shape in the plan and record that it is provisional.

**Environment**

The Supabase project already exists and responds. I checked it on 26 Nov 2026:

- `GET /auth/v1/health` with the key → **200**
- `GET /rest/v1/places` with the key → **404 `PGRST205`, "Could not find the table 'public.places'"** — so the key is valid and no tables exist yet.

Write these into `.env.local` (already done, but confirm before building):

```
NEXT_PUBLIC_SUPABASE_URL=https://cohtagkdmrnkkrxgjhmk.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_VvLWq8YBw_TzvJEt0UbwGg_30RUQAdv
```

**Read this before wiring the database.** Per the tech stack there is **no Supabase client in the browser**, and the publishable key is not used to read or write data. All database access is server-side through `SUPABASE_SERVICE_ROLE_KEY`, which is still empty in `.env.local` — fill it from the Supabase dashboard yourself, never paste it into chat, and never commit `.env.local`. The three tables are `places`, `rate_limit` and `gen_error`, with RLS enabled and no policies. Also fill `MODEL_API_KEY`, `MODEL_ID`, `MODEL_BASE_URL` and `RATE_LIMIT_SALT` for the generation and guardrail steps.

**Order**

Start at Step 1 of the implementation plan and work in order. Every step ends in something opened on a phone; run that step's Verify line and paste the real output into `WORKLOG.md` before calling it done. "Built" without "tested" is not done.

The existing Supabase project removes exactly one thing: the project-creation work in Step 6. It does not move any other step.

**Do not skip to the weather step.** In the current plan, Step 5 is live weather. Starting there would skip the input contract (Step 2) and the plan shape (Step 3), which the plan puts first precisely because they are the most expensive things to change later. If you want to start at weather anyway, say so first, and accept that the form and the plan shape will be built afterwards around whatever the model happened to return.

**Tests**

Use the repo's `node --test` runner for units and add `@playwright/test` for the one phone flow. Do not add Vitest.

**Secrets**

Only the publishable key may ever be public. The service-role key and the model key stay in server-side environment variables and must not appear in browser code, in a commit, or in a URL. Before shipping, scan the built output for both and confirm nothing leaks.

**Evidence**

Report only what you ran. Paste real command output; mark anything you did not verify as `UNVERIFIED:`.

**When you finish, tell me**

- the live URL, and the fact that you opened it on a phone;
- the screenshot you looked at at 375 px and at 1440 px, and what you fixed after looking;
- the contrast ratios written into `WORKLOG.md`;
- anything in the PRD you did not complete, and why.

---

## Notes for the human — what changed from the previous prompt

1. **The app swapped.** The loan board, the money total, the "quiet ones" strip and the outcome logging are gone. The travel app's one screen is the form plus the generated itinerary plus the download.
2. **"Realistic demo data" became the Step 3 fixture.** There is no board to seed; the demo data is the hand-written itinerary rendered before the model is wired.
3. **"Skip to step 5" was moved.** In this plan Step 5 is live weather, and starting there skips the input contract and the plan shape. The only safe skip created by an existing Supabase project is Step 6's project creation.
4. **The publishable key is written but not used in the browser.** The stack has no browser-side Supabase client; the app needs the service-role key server-side, which is still blank on purpose.
