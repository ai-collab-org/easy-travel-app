# REPORT — Chaseboard (loan follow-up board)

## Status per part

**Next.js app, one board screen: DONE**
- evidence: `npm run build` -> `✓ Compiled successfully in 1076ms`; `npm test` -> 6 pass, 0 fail; `npx tsc --noEmit` -> no output.

**Supabase schema, RLS, grants, demo data: DONE**
- evidence: `apply_migration` -> `{"success":true}`; `execute_sql` -> `[{"total_rows":13,"active_rows":12,"quiet_rows":5,"total_outstanding":"1418500.00"}]`.

**Live total and settlement: DONE**
- evidence: browser test -> before `₹14,18,500`, after `₹11,53,500`; toast `Settled. ₹2,65,000 removed from the total.`; Meena Joshi left both main and quiet lists. DB row kept with `settled_at` set.

**Quiet strip (7+ days, never-called included): DONE**
- evidence: logging `No answer` on never-called Sunita Rao -> quiet cards `5 -> 4`, Sunita rejoined the main list as `Contacted`, total unchanged.

**Logging an outcome moves stage: DONE**
- evidence: `no answer`/`spoke` -> `Contacted`, `promise` -> `Promised`, `settled` -> `Settled`; formula covered by `npm test`.

**Three distinct states, never one blank page: DONE**
- Missing setting: live test -> `Configuration / A setting is missing`, names both variables.
- Supabase failed: live test (real URL, request aborted in the browser) -> `Connection / The call to Supabase failed` + `TypeError: Failed to fetch`.
- Empty book: live test (real URL, empty response) -> `Empty book / No loans on the board yet`.
- No second server and no fake Supabase address were used.

**Phone layout: DONE**
- evidence: 375 px Playwright run -> `scrollWidth: 375`, `innerWidth: 375`, one column, all buttons ≥ 44 px; screenshot `shots/board-375.png`.

**Demo data realism: DONE**
- 12 active loans + 1 settled loan, rupee balances, Indian borrower names and phone numbers, promises, quiet and never-called examples.

## What the policies let anyone do

One line: **anyone with the publishable browser key can read, insert, update and delete every row in `public.loans` — all four policies are open to `anon` and `authenticated`.** That is deliberate for this demo, and it means the board has no login or role protection yet.

## What broke and how I fixed it

1. **`tsc` rejected the `.ts` import in the test file.** Added `allowImportingTsExtensions` to `tsconfig.json`; type check then passed. Node 25 strips the types natively for `node --test`.
2. **The quiet strip laid out 4 + 1 cards at 1440 px.** Forced three equal columns at ≥ 1080 px; it now reads 3 + 2.
3. **The Next.js dev badge sat in the corner.** Set `devIndicators: false` in `next.config.mjs`.
4. **First mobile screenshot looked clipped.** The Chrome `--window-size` screenshot was the artifact: Playwright measured `document.scrollWidth = 375 = innerWidth`, and the Playwright screenshot at 375 px shows no horizontal overflow. No CSS overflow exists.
5. **Playwright could not click the visually hidden radio input.** It clicked the label instead; real users click the label too. No code change needed.
6. **A “Multiple GoTrueClient instances” console notice appeared.** Moved the Supabase client from a component-level `useMemo` to one module-level client; the notice is gone from the final run.

## Claims ledger

| Claim | Proof |
|---|---|
| The app builds and type-checks | `npm run build` -> compiled successfully; `npx tsc --noEmit` -> no output |
| Logic tests pass | `npm test` -> 6 pass, 0 fail |
| The table has 13 rows, 12 active, 5 quiet | `execute_sql` aggregate output above |
| The headline total reconciles to active rows | SQL sum `1418500.00`; screen renders `₹14,18,500` |
| Settlement drops the total by exactly the loan | Browser before/after `₹14,18,500` -> `₹11,53,500`, difference `₹2,65,000` |
| A settled loan leaves the board but not the database | Board counts 0; DB query `stage=settled`, `settled=true` |
| Quiet loans leave the strip when called | Quiet count `5 -> 4`; Sunita appears in main list |
| Bad input is refused and writes nothing | Empty-note submit -> error shown, 7 rows unchanged, drawer still open |
| Three states are distinct | Live runs above produced three different eyebrows/titles |
| Phone width has no sideways scroll | `scrollWidth 375 = innerWidth 375` |
| Final server runs with the real `.env.local` | `npm run dev` -> `Ready in 145ms`; Playwright HTTP 200, 7 rows, 5 quiet |
| Page opened for the member | `open http://localhost:3000/` -> opened |

## What I would tell the next person

- **Deviation from the documents, by the member's instruction:** the app is Next.js (not the Vite SPA in `TECH-STACK.md`) and the schema is one `loans` table with history in a JSONB column (not `profiles` + `call_logs` + `stage_transitions`). The member explicitly asked for Next.js and “a table”. The PRD's definitions still drive the behaviour.
- **No authentication.** The PRD wanted named users via Supabase Auth; this build has a fixed caller roster in a dropdown and fully open RLS. For a real team, turn on Supabase Auth, restrict `anon`, and derive the caller from `auth.uid()`.
- **Total is computed in the browser** from active rows, not by a SQL view. With 5,000 rows this should move to a view or RPC; at 12 it is exact and fast. The reconciliation was checked against SQL.
- **Money is `numeric(12,2)` and displayed in INR with `Intl.NumberFormat('en-IN')`.** No floats in storage.
- **Failure states are code paths, not copy variants:** `lib/board.ts` resolves `missing_config` before `loading`, `error` and `empty`; the tests assert the order and the distinct titles.
- The dev server is one session process (`npm run dev`). If the terminal closes, run `npm run dev` in this folder and open `http://localhost:3000`.
