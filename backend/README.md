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
model, Nuitee, Geoapify and Supabase keys here only.

Destination autocomplete, starting-location search and airport suggestions use
Geoapify. Set `GEOAPIFY_API_KEY` in `backend/.env`; the key is used only by
FastAPI and is never sent to the browser. Geoapify results are cached, and
provider/configuration errors are returned to the form instead of silently
falling back to another search provider.

Nominatim is used only to reverse-geocode hotel locality labels. Driving
estimates and stop ordering use OSRM. The backend-only service settings are:

```env
GEOAPIFY_API_KEY=your-server-side-key
NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org
OSRM_BASE_URL=https://router.project-osrm.org
```

Geoapify requires an API key; Nominatim reverse geocoding and the public OSRM
pilot endpoint do not. Nominatim and OSRM are best-effort and may throttle.
Route durations are not live traffic or flight-time estimates. Restart FastAPI
after changing backend settings.
