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
