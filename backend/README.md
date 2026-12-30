# Native Plant Finder Notes — FastAPI Backend

REST API for the Native Plant Finder Notes mobile app (`Source-Code/`).

Stack: **Python FastAPI + Pydantic + Supabase Auth (JWT) + Supabase PostgreSQL**. Local development and automated tests can also run against a built-in in-memory store when `DATABASE_URL` is unset.

## Local setup (Windows)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env` with your Supabase project settings (server-side only — never expose these in `Source-Code/.env`).

## Running the server

Default mode (`AUTH_MODE=jwt`) requires real Supabase access tokens. Tokens are verified either via JWKS (`SUPABASE_JWKS_URL`, or derived from `SUPABASE_URL` + `/auth/v1/.well-known/jwks.json`) using `SUPABASE_JWT_ALGORITHMS` (default `RS256,ES256`), or via the legacy HS256 `SUPABASE_JWT_SECRET` when set. Audience defaults to `SUPABASE_JWT_AUDIENCE=authenticated`. Regardless of token claims, a user's effective role always comes from `profiles.role` in the database (`user` for newly auto-created profiles), and `require_admin` returns `403` for non-admins.

```powershell
# from backend/
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- OpenAPI docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/api/v1/health`

### Local development without Supabase JWTs (`AUTH_MODE=dev`)

Set `AUTH_MODE=dev` in `backend/.env` **for local development only**. Requests may then pass:

- `X-Dev-User-Id`: user UUID
- `X-Dev-Email` (optional)
- `X-Dev-Role: admin` (only applied when creating a new dev profile)

Without `DATABASE_URL`, the server uses the non-persistent in-memory store (data resets on restart).

## Database migrations and seed data

When `DATABASE_URL` is configured (Supabase Postgres connection string, include `?sslmode=require`):

```powershell
$env:DATABASE_URL = "postgresql://postgres:PASSWORD@db.xxxx.supabase.co:5432/postgres?sslmode=require"

# Apply SQL migrations (app/db/migrations/0001_init.sql, 0002_plant_care_fields.sql)
.\.venv\Scripts\python.exe scripts\migrate.py

# Seed the curated 56-species native catalog (idempotent upsert by id / scientific_name)
.\.venv\Scripts\python.exe scripts\seed_plants.py

# Promote an existing Supabase Auth user to admin
.\.venv\Scripts\python.exe scripts\bootstrap_admin.py --email admin@example.com
```

You can also set `AUTO_APPLY_MIGRATIONS=true` in `.env` so migrations run on startup.

### RLS note

Row Level Security policies are enabled for direct PostgREST/anon-key access. The FastAPI service connects via `DATABASE_URL` (database role) and enforces ownership/role checks in code.

## Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

15 tests pass, including `app/tests/test_plant_care.py` (plant care field create/update/pull sync and non-admin visibility).

## API overview (`/api/v1`)

- `GET /health`
- `GET|PATCH /me`
- `GET /plants`, `GET /plants/{plant_id}`
- `POST /admin/plants`, `PUT /admin/plants/{plant_id}`, `DELETE /admin/plants/{plant_id}` (admin only)
- `GET|POST /notes`, `GET|PUT|PATCH|DELETE /notes/{note_id}` (owner only)
- `GET|POST /favorites`, `DELETE /favorites/{plant_id}` (owner only)
- `POST /sync/pull`, `POST /sync/push` (offline sync with `client_mutation_id` idempotency and tombstones)
- `GET /admin/users`, `PATCH /admin/users/{user_id}/role` (admin only)

### Behavior notes

- All non-2xx errors (except unhandled `500`s) use the JSON envelope `{"error": {"code", "message", "details"}}`.
- Cross-user access to an existing note returns `403`; nonexistent or soft-deleted notes return `404`. `GET /notes` only returns the caller's own notes.
- `POST /sync/pull` returns unpublished (draft) plants only to admin callers; non-admins receive published plants and soft-delete tombstones for plants that were published.
- `plants` carries four care columns (`sunlight`, `soil`, `water`, `growing_conditions` from `0002_plant_care_fields.sql`) accepted by admin create/update and returned by plant and sync-pull endpoints. `scripts/seed_plants.py` reads `Source-Code/src/data/curated-plants.json` so the server catalog shares the exact 56 UUIDs and care fields bundled in the mobile app.
- `POST /sync/push` returns HTTP `200` with per-item results (`acked`, `conflict`, or `error`). Idempotency keys (`client_mutation_id`) are cached only for `acked` and `conflict`, never for `error`. Malformed batch payloads (for example an invalid `base_updated_at` timestamp) return HTTP `422` for the batch so clients can fall back to per-item pushes.
