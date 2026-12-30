# Native Plant Finder Notes

A mobile-first, offline-capable native plant catalog with private field notes and favorites.

- **Mobile app** ([`Source-Code/`](Source-Code/)): React Native + Expo (SDK 58) + TypeScript, Expo Router (`src/app/`), on-device SQLite (`expo-sqlite`), Supabase Auth (`@supabase/supabase-js`).
- **Backend API** ([`backend/`](backend/)): Python FastAPI REST API (`/api/v1`), Supabase Auth JWT verification (JWKS RS256/ES256 or HS256 secret), PostgreSQL (`pg8000`) or an in-memory store for local development/tests.
- **Plan & architecture reference**: [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md).

## Monorepo layout

```text
.
├── Source-Code/          # Expo / React Native mobile app (Expo Router in src/app)
│   └── src/
│       ├── app/          # Routes: (auth), (tabs), plants/[plantId], notes/[noteId], admin
│       ├── components/   # Reusable UI, plant, note, and feedback components
│       ├── config/       # Public env config (EXPO_PUBLIC_*)
│       ├── constants/    # Theme tokens, DB name/version constants
│       ├── db/           # SQLite schema, migrations, transaction runner, repositories
│       ├── features/     # Feature hooks/providers (auth)
│       ├── hooks/        # Shared hooks (live SQLite queries)
│       ├── lib/          # Formatting / JSON helpers
│       ├── services/     # Supabase client and FastAPI client
│       ├── sync/         # Outbox push/pull engine, SyncContext, conflict helpers
│       └── types/        # Shared domain and DTO types
├── backend/              # FastAPI service
│   ├── app/              # API routes, auth/security, repositories (memory + Postgres), services
│   ├── migrations/       # SQL migrations (0001_init.sql: tables, indexes, triggers, RLS)
│   ├── scripts/          # migrate.py, bootstrap_admin.py, seed_plants.py
│   └── app/tests/        # Pytest suite
└── IMPLEMENTATION_PLAN.md
```

## Quick start (local, end-to-end)

### 1. Start the backend

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

For local testing without a Supabase project, set `AUTH_MODE=dev` in `backend/.env` (development only — accepts `X-Dev-User-Id` headers; leave `DATABASE_URL` empty to use the non-persistent in-memory store). For real Supabase Auth tokens, leave `AUTH_MODE=jwt` and configure `SUPABASE_URL` and/or `SUPABASE_JWT_SECRET`.

```powershell
# from backend/
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Health check: `http://localhost:8000/api/v1/health` · OpenAPI docs: `http://localhost:8000/docs`.
See [`backend/README.md`](backend/README.md) for Postgres migrations, seeding sample plants, bootstrapping the first admin, and `AUTH_MODE` details.

### 2. Start the mobile app

```powershell
cd Source-Code
npm install
Copy-Item .env.example .env.local
```

Edit `.env.local`:

- `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (or `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) from your Supabase project. Only public client keys belong here — never a `service_role` secret.
- `EXPO_PUBLIC_API_URL` pointing at the FastAPI server **including `/api/v1`**:
  - Android Emulator -> host loopback: `http://10.0.2.2:8000/api/v1`
  - Physical device on same Wi-Fi: `http://<your-LAN-IP>:8000/api/v1` (bind uvicorn with `--host 0.0.0.0`)

```powershell
npm start            # Expo dev server (then press a / i / w)
npm run android
npm run ios
npm run web          # app.json sets COOP/COEP headers required by expo-sqlite on web
```

## Core behavior and invariants

- **Authenticated MVP:** Supabase Auth email/password sign-in and sign-up. Route access is guarded in `src/app/_layout.tsx` via `Stack.Protected` (`(auth)`, signed-in, and `admin` groups).
- **Roles:** The backend derives `admin` vs `user` from the `profiles.role` column in the database — never from a client-supplied role claim. New accounts default to `user`. Promote an admin with `backend/scripts/bootstrap_admin.py --email ...`.
- **Plants are admin-managed and online-only:** Admin create/update/delete calls the FastAPI `/admin/plants` endpoints directly and requires connectivity (never queued in the offline outbox). Non-admins receive published plants only (unpublished drafts are never sent to non-admin pulls). Plant deletes are soft-delete tombstones.
- **Notes and favorites are private and offline-first:** Notes belong to their owner only (other users get `403` on existing notes, `404` on nonexistent/deleted ones). Creates, edits, and deletes write to SQLite immediately and enqueue coalesced rows in `mutation_outbox`.
- **Sync cycle:** `runSyncCycle` runs **pull -> push (batches of 50, max 5 rounds) -> pull**, deduplicated per user with `activeSyncs`. Auto-sync triggers on sign-in, reconnect (`NetInfo`), app foreground (`AppState`), and manual "Sync now" in Settings.
- **Idempotency & retries:** Every outbox row carries a `client_mutation_id`. Server push caches idempotency for `acked` and `conflict` results (never transient `error` results), so safe retries never duplicate notes. Transient network/5xx failures back off (`failed`); permanent per-item errors land in `error` and can be retried or discarded from Settings. Batch-level `401` and `400/422` (malformed batch item) recover cleanly without losing queued rows.
- **Explicit conflict handling (no silent data loss):** Pushes send `base_updated_at` (last known server version). When the server version is newer, push returns a per-item `conflict` result with HTTP `200`; the local edit/delete is stored in `note_conflicts` (`local_json` + `server_json`) and surfaced in the UI. Resolution options:
  - **Keep mine:** rebase onto the server's `updated_at` and push your version (including a reviewed local delete).
  - **Keep server:** adopt the server version and discard the queued local change.
  - **Keep both:** keep the server version on the original note and save your offline version as a new note titled `"<title> (my offline copy)"`.

## Verification

All Phase 1 foundation checks pass locally:

- Backend unit/integration tests: `cd backend; .\.venv\Scripts\python.exe -m pytest -q` (13 tests, covering JWT/dev auth, admin guards, cross-user note isolation `403`/`404`, unpublished draft visibility, tombstones, and sync idempotency/conflicts).
- Mobile static checks: `cd Source-Code; npm run typecheck`, `npm run lint`, `npx expo-doctor`.
- Metro bundling: `npx expo export --platform all` bundles Android, iOS, and Web successfully.
- Cross-layer E2E verification: mobile SQLite schema + repositories + sync engine + `api-client` exercised against a live JWT-mode FastAPI server (22 scenarios covering offline compaction, edit/edit and delete/edit conflicts with `keep-mine`/`keep-server`/`keep-both`, in-flight create races, 401 backoff/re-auth, batch 400/422 fallback, non-retryable per-item errors, discard/retry semantics, crash-orphaned `in_flight` recovery, concurrent local writes, and draft visibility).

### Known limitations / not yet verified against live services

- `PostgresRepository` (`pg8000`) and Supabase cloud Auth/JWKS are implemented but have **not** been run against a live Supabase project in this environment (no cloud credentials provided); live runs so far used the in-memory repository and local HS256 JWTs.
- Note that with a non-superuser Postgres role, RLS applies; FastAPI enforces ownership/admin checks in code as well.
- `npm audit` reports 3 moderate transitive vulnerabilities in Expo's dependency tree. Do **not** run `npm audit fix --force` — it upgrades Expo/React Native outside SDK-pinned versions and breaks compatibility.
