# Travio Python API

FastAPI service for the split Travio app.

## Local run

```bash
cd backend
uv venv .venv --python 3.12
uv pip install -r requirements.txt --python .venv/bin/python
cp .env.example .env   # then fill the keys
PYTHONPATH=. .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Health: `http://127.0.0.1:8000/health`
Docs: `http://127.0.0.1:8000/docs` (API routes require `X-Internal-Token`).

The frontend calls this service through the Next BFF at `/api/backend/*`.
Set `PYTHON_API_URL` and `INTERNAL_API_TOKEN` in the root `.env.local`; keep the
model, Nuitee and Supabase keys here only.

Route location autocomplete and driving estimates use Photon and OSRM from
OpenStreetMap. If Photon is unreachable, location search falls back to OSM
Nominatim (throttled to at most one request per second). The public pilot
defaults are:

```env
PHOTON_BASE_URL=https://photon.komoot.io
NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org
OSRM_BASE_URL=https://router.project-osrm.org
```

They require no API keys. For a compatible hosted or self-hosted instance, set
the corresponding base URL in `backend/.env` and restart FastAPI. Public
services are best-effort and may throttle; route durations are not live traffic
or flight-time estimates.
