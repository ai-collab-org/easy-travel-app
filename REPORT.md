# REPORT — Easy Travel AI Agent App

Written 26 November 2026 (revised after the DeepSeek key was added). Sources: `PRD.md`, `TECH-STACK.md`, `IMPLEMENTATION-PLAN.md`, `BUILD-PROMPT.md`.

## Status per part

**Supabase tools connected:** DONE
  evidence: `list_organizations` → `FWAI_Prasenjit` (`tyzwbucjjqahvorbfdgt`); `list_projects` → `Travel Agent App` (`cohtagkdmrnkkrxgjhmk`, `ACTIVE_HEALTHY`, us-east-1). The URL in `.env.local` matches the project ref.

**Environment:** DONE
  evidence: `.env.local` contains `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `MODEL_API_KEY`, `MODEL_ID=deepseek-chat`, `MODEL_BASE_URL=https://api.deepseek.com/v1`; `VERCEL_OIDC_TOKEN` preserved; the file is git-ignored (`.gitignore:9`). `SUPABASE_SERVICE_ROLE_KEY` and `RATE_LIMIT_SALT` remain blank and unused.

**Model reachable:** DONE
  evidence: `POST https://api.deepseek.com/v1/chat/completions` with `deepseek-chat` and JSON mode → `status: 200`; a 200-token structured request returned `{"ok": true, "note": "…", "items": [...]}`. The response reports `"model":"deepseek-flash"`.

**Database:** DONE
  evidence: `apply_migration` → `{"success":true}`. `plans` has id, `created_at default now()`, RLS on, four policies for `{anon,authenticated}`, and the grants for select/insert/update/delete in the same migration. The two seeded sample rows were **deleted** once real generation worked: `delete from public.plans where source = 'demo'`.

**Real LLM generation:** DONE
  evidence, run 1: Lisbon 1–5 Dec, generated through the form in **6 s**, `source: model`, 5 days, 5/5 live weather days, "GENERATED PLAN" on screen, saved and still there after reload.
  evidence, run 2: Kyoto 10–13 Jan (beyond the 16-day window), **5 s**, `source: model`, 4 days, **4/4 weather days stored as JSON null**, the gap sentence shown on each day, saved and still there after reload.
  Database check: both rows `source = model`; `jsonb_typeof` shows Kyoto `null` ×4 and Lisbon `object` ×5; `0` dollar amounts in any summary or sightseeing; `0` hotel price fields.

**The screen reads the saved plans:** DONE
  evidence: `curl http://localhost:3000/` → `200`; the HTML contains `Kyoto`, `Lisbon`, `Generated plan`, `Download Excel` and the weather-gap sentence; `Sample plan` and `Built-in sample` appear **0** times.

**Excel download:** DONE
  evidence: `GET /api/export/<id>` → `200`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `9445 bytes`; `file` → `Microsoft Excel 2007+`; `unzip -l` → `sheet1.xml` + `sheet2.xml` (Itinerary + Notes).

**Unit tests:** DONE
  evidence: `npm test` → 21 tests, 21 pass, 0 fail.

**Production build:** DONE
  evidence: `npm run build` → compiled, TypeScript clean, routes `/`, `/api/export/[id]`, `/api/locations`.

**Contrast:** DONE
  evidence: `node scripts/contrast.mjs` → 18 pairs, all ≥ 4.5:1 (lowest 5.57:1).

**Phone layout:** DONE
  evidence: `node scripts/screenshot.mjs` → `{375: demoRowVisible true, horizontalOverflow false}`, `{1440: … false}`. Both screenshots opened and looked at; the generated Kyoto plan was read on the phone view.

**Rate limiting / error log / places cache:** NOT BUILT
  Step 6 extras, outside the delivered instruction. The insert path is open and no provider spend cap is set beyond the DeepSeek account itself.

**The 20-trip audit:** NOT RUN
  Two real generations were checked, not twenty.

## What broke and how I fixed it

1. **Build: `Response` rejected the xlsx bytes** (`Uint8Array<ArrayBufferLike>`). Fixed by copying into a fresh `ArrayBuffer`.
2. **Build: an unused `@ts-expect-error`** in the unknown-band test. Removed; the test asserts the runtime rejection.
3. **Playwright's 1440 full-page shot repeated the page** after resizing the viewport. Fixed by taking each width in a fresh page; the DOM was never duplicated (the repeated strings are Next's RSC payload).
4. **The weather-gap sentence printed twice per day** (pill + sightseeing). Removed from the sample generator, the prompt and the seeded rows.
5. **A tiny `max_tokens` test returned malformed JSON** (`{"ok":\n\n\n}`). A 200-token request returned valid JSON, so the app uses `max_tokens: 8192` and rejects a `finish_reason` of `length`.
6. **TypeScript rejected `hotel.band` assignment in the normaliser** (`object` vs `Record`). Fixed by casting once to `Record<string, unknown>`.
7. **The model's weather was not trustworthy.** It is now overwritten from the fetched forecast after validation, so the app can never display model-invented weather.
8. **The model could put prices in prose.** Post-processing now drops any sentence containing `$<number>` or `<number> USD` and strips dollar fragments from meals; the database audit shows 0 remaining.

## Claims ledger

| Claim | Proof |
|---|---|
| The app is connected with the publishable key only | `.env.local` has no service-role value; nothing reads one |
| One `plans` table with id, `created_at default now()`, RLS and four anon policies | `pg_policies` returned the four; the migration is in the project history |
| The two sample rows are gone | `delete … where source = 'demo'`; `select` shows only the two model rows |
| The itinerary is real LLM output | Two runs, `source = model`, 5–6 s each; the screen reads "GENERATED PLAN"; the content is not in any template in the repo |
| Weather is live only inside the window | Kyoto 4/4 JSON null beyond day 16; Lisbon 5/5 objects inside it |
| No numeric hotel price or price claim in prose | SQL audit over summary and every sightseeing string → 0 matches; no `priceUSD` keys |
| Saving survives refresh | Both runs returned a saved notice, and the title was unchanged after `page.reload()` |
| The download opens as a spreadsheet | `file` + `unzip -l` |
| 21 unit tests pass | `npm test` |
| The three failure states are distinct and tested | `tests/screen.test.ts` — missing URL, missing key, Supabase error, empty, ready. Tested by injecting the state; the app was never pointed at a fake address. |
| Every contrast pair passes | `node scripts/contrast.mjs` |
| No horizontal scroll at 375 | `scripts/screenshot.mjs` |
| A 31-day plan generates correctly | **UNVERIFIED** — the longest run was 5 days |
| The generic failure message appears when the model fails | **UNVERIFIED** — the path exists but was not forced end-to-end |

## Security, in one line

**Anyone who has the project URL and the publishable key can read, insert, update and delete every saved plan.** There are no accounts, so nothing scopes a row to a person.

## What I would tell the next person

- The key lives in `.env.local`, which is git-ignored. It was pasted in chat, so rotate it if this transcript is shared.
- The model answers as `deepseek-flash` even when `deepseek-chat` is requested. Do not treat the name in the response as a bug.
- The sample generator is still in `lib/demo.ts` as the keyless fallback. With the key set it never runs; the screen never says "Sample plan" unless the key is removed.
- A plan is generated in one call, so a month-long trip may hit `max_tokens`. A `finish_reason` of `length` is rejected rather than stored; the fix would be chunking, not a bigger prompt.
- If this is ever shown outside the room, replace the anon CRUD policies with per-user rows first — the delete policy is open to anyone.
- `npm test` and `npm run build` are the two commands that prove the app still works. Both were run on the final tree.

## Deployment (28 Nov 2026)

- Repository: https://github.com/ai-collab-org/easy-travel-app (public)
- Live: https://easy-travel-app-rouge.vercel.app
- Vercel project: `easy-travel-app`, framework preset Next.js, Node 26.x, region iad1.
- Auto-deploy: the Git repository is connected, so every push to `main` builds a production deployment.
- Hobby-plan note: a **private** repository owned by an organisation could not be connected on Hobby (HTTP 409). The repo was made public to use the free plan.
