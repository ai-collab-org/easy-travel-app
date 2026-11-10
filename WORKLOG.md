# WORKLOG — Chaseboard (loan follow-up board)

Built 9–10 Nov 2026. Each line: what I did -> the command I ran -> what it actually printed.

- Read the brief in order -> `PRD.md`, `TECH-STACK.md`, `IMPLEMENTATION-PLAN.md` -> 379 / 312 / 214 lines; defaults A4–A14 used.
- Checked the two settings the member pasted -> `cat .env.local` -> `NEXT_PUBLIC_SUPABASE_URL=https://kfaorogoobriexgnenvb.supabase.co`, publishable key present (matches the chat value). Project creation skipped per instruction.
- Confirmed the project exists and is healthy -> Supabase `list_projects` -> `kfaorogoobriexgnenvb` / `FWAI_Demo` / `ACTIVE_HEALTHY` / `us-west-2`.
- Applied schema, RLS, policies, grants, realtime and demo rows -> Supabase `apply_migration` named `loan_followup_board` -> `{"success":true}`.
- Checked the table has rows -> Supabase `execute_sql` aggregate -> `[{"total_rows":13,"active_rows":12,"quiet_rows":5,"total_outstanding":"1418500.00"}]`.
- Installed the app dependencies -> `npm install next react react-dom @supabase/supabase-js` -> Next 16.4.6, React 19.3.1, supabase-js 2.119.0.
- Ran the pure-logic tests (config, states, quiet boundary, split, stages, validation) -> `npm test` -> `tests 6`, `pass 6`, `fail 0`.
- Type-checked the app -> `npx tsc --noEmit` -> no output (success).
- Production build -> `npm run build` -> `✓ Compiled successfully in 1076ms`, route `/` prerendered.
- Settlement test in a real browser -> Playwright against `http://localhost:3000` -> before `₹14,18,500`, after `₹11,53,500`, toast `Settled. ₹2,65,000 removed from the total.`, Meena Joshi rows 1 -> 0. Difference equals `₹2,65,000`. DB still holds the row: `stage=settled`, `settled=true`, `history_len=2`.
- Validation test -> clicked Save with an empty note -> `Add a short note about what was said.`, main rows still 7, drawer still open (nothing written).
- Quiet-strip test -> logged “No answer” on never-called Sunita Rao -> quiet cards `5 -> 4`, Sunita appears in the main list as `Contacted`, total unchanged at `₹11,53,500` (settlement already applied).
- Restored the two test rows to their seed values -> Supabase `execute_sql` updates + aggregate -> back to `total_rows 13, active 12, quiet 5, total 1418500.00`.
- Missing-setting state, live (same server, real folder, no fake URL) -> removed `.env.local`, restarted the one dev server -> eyebrow `Configuration`, title `A setting is missing`, code names `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Restored the file afterwards.
- Error state, live, without a fake address -> Playwright aborted the real Supabase REST request -> eyebrow `Connection`, title `The call to Supabase failed`, code `TypeError: Failed to fetch`.
- Empty state, live, without a fake address -> Playwright answered the real URL with an empty array -> eyebrow `Empty book`, title `No loans on the board yet`.
- Checked colour contrast -> `node` WCAG script -> white/brand `8.98:1`, summary label/brand `7.07:1`, eyebrow/brand `5.13:1`, ink/amber `9.27:1`, quiet copy/amber `6.08:1`, ink/paper `14.79:1`, ink-soft/surface `6.72:1`, white/brand-deep `12.66:1`, amber/ink `9.27:1`. All ≥ 4.5:1.
- Final run procedure -> stopped all dev servers, `rm -rf .next`, started one `npm run dev` -> `✓ Ready in 145ms`, `Local: http://localhost:3000`.
- Final confirmation with the real env -> Playwright at 1440 px and 375 px, HTTP 200 -> `rows:7`, `quiet:5`, total `₹14,18,500`, `scrollWidth` equals viewport at both sizes. Screenshots: `shots/board-1440.png`, `shots/board-375.png`.
- Opened the board for the member -> `open http://localhost:3000/` -> opened in the default browser.
