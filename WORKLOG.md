# WORKLOG — Easy Travel AI Agent App

26 Nov 2026. One line per slice: what I did -> the command -> what it printed.

Supabase connected and confirmed -> `list_organizations` / `list_projects` -> org `FWAI_Prasenjit`; project `Travel Agent App` `cohtagkdmrnkkrxgjhmk` `ACTIVE_HEALTHY`.

Project reachable with the publishable key -> `curl /auth/v1/health` with `apikey` -> `200`; `GET /rest/v1/places` -> `404 PGRST205` (key valid, table missing).

Env written -> checked names only -> `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `VERCEL_OIDC_TOKEN` preserved.

Schema + demo data applied -> `apply_migration create_plans_table_with_demo` -> `{"success":true}`.

Rows and policies verified -> `execute_sql` -> 2 rows (Lisbon 5 days, Kyoto 4 days); 4 policies `{anon,authenticated}`.

Date rules -> `npm test` -> 21 tests, 21 pass.

Build -> `npm run build` -> compiled, TypeScript clean, 3 routes.

Dev server -> `npm run dev` -> ready on 3000.

Home page -> `curl -s localhost:3000/` -> `200`; HTML contains Lisbon, Casa Verde, Kyoto, Sample plan, Download Excel, weather-gap sentence.

Type-ahead -> `curl /api/locations?q=Lis` -> `200` with Lisbon, Portugal first.

Export -> `curl /api/export/<kyoto-id>` -> `200`, 9102 bytes, `file` says `Microsoft Excel 2007+`, 2 worksheets.

Save + refresh -> `node scripts/flow.mjs` -> saved Braga, updated without reload, `afterReload: "Braga, Portugal"`, 3 days.

Test rows removed -> `delete from plans where place in ('Porto','Braga')` -> 2 rows remain.

Contrast -> `node scripts/contrast.mjs` -> 18/18 pass, lowest 5.57:1.

Screenshots -> `node scripts/screenshot.mjs` -> `{375, demoRowVisible:true, horizontalOverflow:false}`; `{1440, demoRowVisible:true, horizontalOverflow:false}`.

Weather duplication removed -> `update plans set plan = replace(...)` -> first day sightseeing now ends at "food market."

Final restart -> stop dev, `rm -rf .next`, `npm run dev` -> ready on 3000.

DeepSeek key tested -> `POST /v1/chat/completions` with `deepseek-chat`, JSON mode -> `200`; 200-token request returned valid JSON.

Model env written -> names only -> `MODEL_API_KEY`, `MODEL_ID=deepseek-chat`, `MODEL_BASE_URL=https://api.deepseek.com/v1`; file still git-ignored.

Real plan 1 -> `PLACE=Lisbon` flow -> 6 s, `source: model`, 5 days, 5/5 live weather, saved, survives reload.

Real plan 2 -> `PLACE=Kyoto START=2027-01-10` -> 5 s, `source: model`, 4 days, 4/4 JSON-null weather (gap labelled), saved, survives reload.

Sample rows removed -> `delete from public.plans where source='demo'` -> only the two model rows remain.

Price audit -> `execute_sql` over summary and sightseeing -> 0 dollar amounts, 0 hotel price fields.

Final build + tests -> `npm test` 21/21; `npm run build` clean; `.next` removed; one dev server on 3000 -> page 200, `Generated plan` present, `Sample plan` 0.

