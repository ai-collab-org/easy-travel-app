# Travio — Easy Travel AI Agent App

Next.js frontend + FastAPI backend. The PRD is `PRD.md`; the split architecture is
`TECH-STACK-WITH-PYTHON.md` and `IMPLEMENTATION-PLAN-WITH-PYTHON.md`.

## Local run

Terminal 1 — Python API:

```bash
cd backend
uv venv .venv --python 3.12
uv pip install -r requirements.txt --python .venv/bin/python
cp .env.example .env   # fill the keys
PYTHONPATH=. .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2 — Next.js:

```bash
npm install
npm run dev -- --port 3001
```

Open http://localhost:3001.

The frontend talks only to `/api/backend/*` (Next BFF), which forwards to
`PYTHON_API_URL` with `INTERNAL_API_TOKEN`. Model, Nuitee and Supabase keys belong
in `backend/.env`, never in the Next environment.

## Brand asset

Place the supplied logo at `public/brand/travio-logo.png`; the header falls back
to a Travio wordmark until that file exists.
