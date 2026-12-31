# Travio — Easy Travel AI Agent App

Travio is a travel-planning app with a **Next.js / TypeScript frontend** and a
**Python / FastAPI backend**. The browser talks only to Next.js; Next forwards
API calls to FastAPI through a server-side BFF.

```mermaid
flowchart LR
  B[Browser<br/>Next.js UI] -->|same-origin /api/backend/*| N[Next.js<br/>dev server :3001]
  N -->|REST + X-Internal-Token| P[FastAPI<br/>:8000]
  P --> S[(Supabase Postgres)]
  P --> H[Nuitee / LiteAPI]
  P --> W[Open-Meteo]
  P --> GA[Geoapify autocomplete]
  P --> G[Nominatim reverse geocoding / OpenStreetMap]
  P --> R[OSRM]
  P --> M[LLM provider]
```

- Frontend: `app/`, `components/`, `lib/` (Next.js App Router, React, TypeScript)
- Backend: `backend/app/` (FastAPI, Pydantic, httpx)
- Product and architecture docs: `PRD.md`, `TECH-STACK-WITH-PYTHON.md`,
  `IMPLEMENTATION-PLAN-WITH-PYTHON.md`

---

## 1. Prerequisites

| Tool | Version used by this project | Notes |
| --- | --- | --- |
| Python | 3.12 (`backend/.python-version`) | FastAPI backend |
| [uv](https://docs.astral.sh/uv/) | 0.8.x or newer | Creates the backend virtualenv and installs packages |
| Node.js + npm | Node 25 / npm 11 (any current LTS works) | Next.js frontend |
| Supabase project | — | Stores the `plans` table |
| LLM API key | DeepSeek by default | Any OpenAI-compatible endpoint works |
| LiteAPI / Nuitee key | — | Sandbox keys start with `sand_` |

You also need outbound internet access for the LLM, hotel, weather, geocoding
and route calls.
Without provider keys the app starts, but plan generation and hotel search will
fail with upstream errors.

---

## 2. Quick start

Run the two services in separate terminals. Backend first.

### Terminal 1 — Python API (port 8000)

```bash
cd backend
uv venv .venv --python 3.12
uv pip install -r requirements.txt --python .venv/bin/python
cp .env.example .env        # then fill in the values, see below
PYTHONPATH=. .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

PowerShell on Windows:

```powershell
Set-Location backend
py -3.12 -m venv .venv
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:PYTHONPATH = "."
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Terminal 2 — Next.js frontend (port 3001)

```bash
npm ci                      # first time; installs the lockfile exactly
npm run dev -- --port 3001
```

Open <http://localhost:3001>.

> The backend must already be running on port 8000 when the frontend starts,
> otherwise the first page render shows a "backend not reachable" message.
> It reconnects on the next request once the backend is up.

---

## 3. Backend setup (`backend/`)

### 3.1 Environment variables

Create `backend/.env` from the checked-in template:

```bash
cd backend
cp .env.example .env
```

| Variable | Required | Default / example | Purpose |
| --- | --- | --- | --- |
| `SUPABASE_URL` | Yes | `https://xxxx.supabase.co` | Supabase project URL |
| `SUPABASE_KEY` | Yes | — | Supabase key used server-side for `plans` reads/writes |
| `MODEL_API_KEY` | Yes* | — | LLM provider API key |
| `MODEL_ID` | No | `deepseek-chat` | Model name |
| `MODEL_BASE_URL` | No | `https://api.deepseek.com/v1` | OpenAI-compatible base URL |
| `HOTEL_API_KEY` | Yes* | — | LiteAPI/Nuitee key; sandbox keys start with `sand_` |
| `HOTEL_API_BASE_URL` | No | `https://api.liteapi.travel/v3.0` | Hotel supplier base URL |
| `GEOAPIFY_API_KEY` | Yes* | — | Server-side city, starting-location and airport autocomplete; never exposed to the browser |
| `NOMINATIM_BASE_URL` | No | `https://nominatim.openstreetmap.org` | Reverse-geocode hotel locality labels; no key for the public service |
| `OSRM_BASE_URL` | No | `https://router.project-osrm.org` | Server-side road-trip optimization and estimates; no key for the public pilot service |
| `INTERNAL_API_TOKEN` | Yes | — | Shared secret between Next.js and FastAPI. **Must match the frontend value.** |
| `STRIPE_SECRET_KEY` | Yes* | `sk_test_…` | Stripe key used for Checkout sessions and captures (*needed for payment/booking) |
| `APP_BASE_URL` | No | `http://localhost:3001` | Public app URL Stripe returns to after payment |
| `CORS_ORIGINS` | No | `http://localhost:3001` | Only used if a browser calls FastAPI directly |

\* `GEOAPIFY_API_KEY` enables location autocomplete; `MODEL_API_KEY` and
`HOTEL_API_KEY` are needed for plan generation and hotel search. The server
boots without them, but affected features return explicit configuration errors.

`backend/.env` is gitignored. Never commit it or paste its values into client-side
code.

Geoapify autocomplete requires `GEOAPIFY_API_KEY` in `backend/.env`; get a key
from Geoapify and keep it server-side. Nominatim reverse geocoding and OSRM
require no key for the public pilot endpoints and may throttle or be unavailable.
Set `NOMINATIM_BASE_URL` and `OSRM_BASE_URL` in `backend/.env` to use compatible
hosted or self-hosted services (base URLs only; the app adds the service paths).
Restart FastAPI after changing settings. Do not configure provider credentials
in `.env.local` or expose them to the browser. Location suggestions credit
Geoapify and OpenStreetMap; the OSM directions link opens in the traveller's
browser, and Travio does not embed map tiles.

### 3.2 Install and run

```bash
cd backend
uv venv .venv --python 3.12
uv pip install -r requirements.txt --python .venv/bin/python
PYTHONPATH=. .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

`PYTHONPATH=.` is required because the app is imported as `app.main:app`.

### 3.3 Verify the backend

```bash
curl http://127.0.0.1:8000/health
# {"status":"ok"}

curl -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8000/openapi.json
# 200
```

- Health: <http://127.0.0.1:8000/health>
- OpenAPI docs: <http://127.0.0.1:8000/docs>
- All `/api/v1/*` routes except `/api/v1/health` require the header
  `X-Internal-Token: <INTERNAL_API_TOKEN>`. Calling them without it returns `401`.
  The Next.js BFF adds this header for you.

---

## 4. Frontend setup (root)

### 4.1 Environment variables

Create a `.env.local` in the project root (gitignored):

```bash
PYTHON_API_URL=http://127.0.0.1:8000
INTERNAL_API_TOKEN=the-same-value-as-backend-.env
NEXT_PUBLIC_HOTEL_SANDBOX=1
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `PYTHON_API_URL` | Yes | Base URL of the FastAPI service |
| `INTERNAL_API_TOKEN` | Yes | Forwarded to FastAPI as `X-Internal-Token`; must match `backend/.env` |
| `NEXT_PUBLIC_HOTEL_SANDBOX` | No | `1` (default) labels hotel results as sandbox; set `0` for live data |

The Next.js process needs the Supabase project URL and **publishable** key for
the standalone Google sign-in page. The publishable key is intended for browser
use; never put a service-role or other secret key in a `NEXT_PUBLIC_` variable.
Model and hotel keys remain server-side in `backend/.env`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | For sign-in | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | For sign-in | Browser-safe Supabase publishable key |

Google sign-in is standalone: it does not gate the planner or associate existing
trips with an account. To enable it, configure the Google provider in Supabase
Auth with the Google OAuth client ID and secret, and add
`http://localhost:3001/auth/callback` to the Supabase redirect URL allowlist.
For a deployed site, add its exact `/auth/callback` URL there too. Keep the
Google client secret in Supabase, not in this app's frontend environment.

### Profile database migration

The registration form stores profile details in Supabase Auth metadata. To also
create a private queryable profile row for both Google and email accounts, have
the Supabase project owner apply
[`supabase/migrations/20261213000000_create_private_profiles.sql`](./supabase/migrations/20261213000000_create_private_profiles.sql)
through the project's approved migration workflow (or the Supabase SQL Editor).
It backfills existing Auth users and adds a trigger for future accounts. RLS
allows authenticated users to read only their own profile; anon receives no
profile access. This does not change saved-trip ownership or policies.

### 4.2 Install and run

```bash
npm ci
npm run dev -- --port 3001
```

Open <http://localhost:3001>. Next.js proxies browser requests:

| Browser calls | Next.js forwards to |
| --- | --- |
| `/api/backend/health` | `GET {PYTHON_API_URL}/health` |
| `/api/backend/places?q=Paris` | `GET {PYTHON_API_URL}/api/v1/places?q=Paris` |
| `/api/backend/route-locations?q=Paris&airportOnly=true` | `GET {PYTHON_API_URL}/api/v1/route-locations` |
| `/api/backend/plans` | `GET/POST {PYTHON_API_URL}/api/v1/plans` |
| `/api/backend/hotels/search` | `POST {PYTHON_API_URL}/api/v1/hotels/search` |
| `/api/backend/plans/{id}/checkout` | `POST {PYTHON_API_URL}/api/v1/plans/{id}/checkout` (Stripe session) |
| `/api/backend/plans/{id}/checkout/complete` | `POST .../checkout/complete` (verify → book → capture) |
| `/api/backend/plans/{id}/exports/xlsx` | `GET .../exports/xlsx` (download streamed back) |

---

## 5. Verify the full stack

With both services running:

```bash
curl -s http://127.0.0.1:8000/health
# {"status":"ok"}

curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3001/api/backend/health
# 200

curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3001/api/backend/plans?limit=5"
# 200 (requires valid Supabase env + matching INTERNAL_API_TOKEN)

curl -s "http://localhost:3001/api/backend/places?q=Paris"
# {"results":[...]}  (requires outbound internet)
```

Then in the browser at <http://localhost:3001>:

1. Search for a destination and fill in the trip form.
2. Select a starting location from autocomplete. In fly-then-rent mode, choose an arrival airport.
3. Generate a plan. This exercises the LLM + Supabase.
4. Search and select a hotel. The app resolves itinerary stops and saves provider-derived road routes.
5. Open a ready daily route in OpenStreetMap or Google Maps. Long Google routes are split into consecutive links so every stop is preserved.
6. Download the plan's KML. In Google My Maps, open or create a map, choose **Add layer → Import**, and upload the file. See [Google's My Maps import guide](https://support.google.com/mymaps/answer/3024836?hl=en).

Plan generation needs a configured model and Supabase; hotel search/verification
needs a valid LiteAPI/Nuitee key. A `502`/`429` means an upstream provider
rejected or throttled a request, not that the local app failed to start.
Routes use OSRM estimates from OSM road data, not live traffic. Fly-then-rent
routes start at the selected airport and exclude flight duration.
Google Maps links open the ordered route without an API key; Google may
recalculate its own route and timing. KML import into My Maps is manual and
does not require Travio to access a Google account. See
[Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)
for link behavior and limits.

---

## 6. Tests and checks

Backend:

```bash
cd backend
PYTHONPATH=. .venv/bin/python -m pytest -q
# 5 passed
```

Frontend:

```bash
npm test          # Node unit tests in tests/
npm run typecheck # tsc --noEmit
npm run build     # production build
```

---

## 7. Project layout

```
app/                  Next.js App Router pages and API routes
  api/backend/[...path]/route.ts   BFF proxy to FastAPI
components/           Plan form, plan view, hotel section, gallery, downloads
lib/                  Frontend API client, formatting and helpers
backend/
  app/main.py         FastAPI app and routes
  app/config.py       Environment loading
  app/models.py       Pydantic request/response models
  app/plan_service.py Plan generation orchestration
  app/nuitee.py       Hotel search, photos, prebook
  app/repo.py         Supabase REST repository
  app/exports.py      Excel and PDF builders
  tests/              pytest suite
scripts/              Browser/Playwright check scripts and screenshots
PRD.md                Product requirements
TECH-STACK-WITH-PYTHON.md        Split-architecture decisions
IMPLEMENTATION-PLAN-WITH-PYTHON.md  Build plan
```

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `401 Unauthorized` from FastAPI | `INTERNAL_API_TOKEN` missing or mismatched | Put the same value in `backend/.env` and root `.env.local`, restart both |
| `502 The Python backend did not respond.` | `PYTHON_API_URL` wrong, or FastAPI not running | Start FastAPI on `127.0.0.1:8000`; check `curl http://127.0.0.1:8000/health` |
| `PYTHON_API_URL is not set.` | Root `.env.local` missing the key | Add it and restart `npm run dev` |
| Plan generation fails with an upstream error | Bad/expired `MODEL_API_KEY`, quota hit | Check the backend log and provider dashboard |
| Hotel search fails or returns nothing | Missing/invalid `HOTEL_API_KEY` | Use a LiteAPI/Nuitee key; sandbox keys start with `sand_` |
| Location suggestions or route estimates are unavailable | Geoapify key/provider error, or OSRM service error/throttling | Check `GEOAPIFY_API_KEY`, retry later, or configure a compatible `OSRM_BASE_URL` in `backend/.env` |
| Supabase read/write errors | `SUPABASE_URL` / `SUPABASE_KEY` wrong, or project paused | Verify the project is active and the key is valid |
| `ModuleNotFoundError: app` | Started uvicorn without the project path | Prefix with `PYTHONPATH=.` from `backend/` |
| Port already in use | Another process on 8000 or 3001 | Stop it, or use another port and update `PYTHON_API_URL` / the frontend URL accordingly |
| Downloads return 404 | Plan ID missing or the BFF path is wrong | Use the app's download buttons; they target `/api/backend/plans/{id}/exports/{format}` |

Backend logs appear in the uvicorn terminal; Next.js logs appear in the
`npm run dev` terminal. Read the full error before changing environment values.

---

## 9. Security notes

- `backend/.env` and root `.env.local` are gitignored. Keep them that way.
- Model and hotel keys and any Supabase secret/service-role key are server-side
  only. The standalone Google sign-in page uses only the Supabase publishable
  key, which is designed to be exposed in a browser.
- `INTERNAL_API_TOKEN` is a service-to-service guard, not user authentication.
- Google sign-in is optional and does not protect planner routes or link trips to
  user accounts.
- Do not add `NEXT_PUBLIC_` prefixes to secrets; anything with that prefix is
  shipped to the browser.
