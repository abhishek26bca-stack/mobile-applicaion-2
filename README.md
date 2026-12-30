# Native Plant Finder Notes

A mobile-first, offline-capable native plant catalog with private field notes and favorites. Guests can browse the full 56-species botanical catalog, save favorites, and keep field notes on-device immediately — no account required — and optionally sign in with Supabase Auth to sync notes and favorites across devices.

- **Mobile app** ([`Source-Code/`](Source-Code/)): React Native + Expo (SDK 58) + TypeScript (strict), Expo Router (`src/app/`, typed routes), botanical light/dark design system, on-device SQLite (`expo-sqlite`, `user_version = 2`), Supabase Auth (`@supabase/supabase-js`).
- **Backend API** ([`backend/`](backend/)): Python FastAPI REST API (`/api/v1`), Supabase Auth JWT verification (JWKS RS256/ES256 or HS256 secret), PostgreSQL (`pg8000`) or an in-memory store for local development/tests.
- **Plan & architecture reference**: [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md).

## Monorepo layout

```text
.
├── Source-Code/          # Expo / React Native mobile app (Expo Router in src/app)
│   ├── assets/plants/    # 56 bundled native plant JPG photos
│   └── src/
│       ├── app/          # Routes: (auth), (tabs), plants/[plantId], notes/[noteId], admin
│       │   └── (tabs)/   # index (Home), explore, favorites, notes, profile
│       ├── components/   # ui/, plants/, notes/, feedback/, StatusCard
│       ├── config/       # Public env config (EXPO_PUBLIC_*)
│       ├── constants/    # Theme tokens (lightColors/darkColors, spacing, radius), DB constants
│       ├── data/         # curated-plants.json (56 species), plant-images.ts (bundled image map)
│       ├── db/           # SQLite schema (v2), migrations, transaction runner, repositories
│       ├── features/     # Feature hooks/providers (auth)
│       ├── hooks/        # Shared hooks (useLiveQuery, useLocalUser)
│       ├── services/     # Supabase client, FastAPI client, guest seed, recently-viewed
│       ├── sync/         # Outbox push/pull engine, SyncContext, conflict helpers
│       ├── theme/        # ThemeProvider + useTheme (light / dark / system)
│       └── types/        # Shared domain and DTO types
├── backend/              # FastAPI service
│   ├── app/              # API routes, auth/security, repositories (memory + Postgres), services
│   │   └── db/migrations # 0001_init.sql (tables, indexes, triggers, RLS), 0002_plant_care_fields.sql
│   ├── scripts/          # migrate.py, bootstrap_admin.py, seed_plants.py
│   └── app/tests/        # Pytest suite
├── previews/             # Mobile preview screenshots (390x844 @2x) and preview-results.txt
└── IMPLEMENTATION_PLAN.md
```

## Quick start (local, end-to-end)

### 1. Start the backend (optional for guest browsing)

Guest browsing, local favorites, and on-device notes work **without** a backend or Supabase project. Run the backend when you want server sync, accounts, or admin catalog management.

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
See [`backend/README.md`](backend/README.md) for Postgres migrations (`0001_init.sql`, `0002_plant_care_fields.sql`), seeding the curated 56-species catalog, bootstrapping the first admin, and `AUTH_MODE` details.

### 2. Start the mobile app

```powershell
cd Source-Code
npm install
Copy-Item .env.example .env.local
```

`.env.local` is optional for guest mode. For sign-in/sync, edit `.env.local`:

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

### 3. Seed server Postgres with the curated catalog (optional)

The app bundles 56 curated North American native species locally (`10000000-0000-4000-8000-000000000001` through `...0056`). Running `backend/scripts/seed_plants.py` against `DATABASE_URL` seeds the exact same IDs and care fields into server Postgres (idempotent upsert by `id` / `scientific_name`), so guest and signed-in catalogs share identical UUIDs:

```powershell
cd backend
.\.venv\Scripts\python.exe scripts\migrate.py
.\.venv\Scripts\python.exe scripts\seed_plants.py
```

## Screens, design system & catalog

- **Five bottom tabs:** **Home** (welcome hero, quick search, sunlight shortcuts with counts, featured carousel, recently viewed, quick shortcuts), **Explore** (header "Explore Plants", search + sunlight chips + Favourites-only filter, live counts, loading/error/empty states), **Favourites**, **My Notes**, **Profile** (Appearance Light/Dark/System selector, sync status + "Sync now" + Retry/Discard for queued items, account/sign-out, optional admin entry).
- **Detail & editor routes:** `plants/[plantId]` (hero photo, common/scientific names, family, native region, habitat, Favourite / Field note buttons, About card, Sunlight/Soil/Water/Bloom care grid, Growing conditions, notes for that plant) and `notes/[noteId]` (create/edit/delete, conflict review UI). Auth screens (`(auth)/sign-in`, `(auth)/sign-up`) include "Continue browsing without an account".
- **Botanical light & dark design system:** `src/constants/theme.ts` defines `lightColors` and `darkColors` (forest greens, white/soft-sage surfaces, accessible contrast), `spacing`, `radius`, `typography`. `src/theme/ThemeContext.tsx` (`ThemeProvider`, `useTheme`) persists `npf.themeMode.v1` (`light` | `dark` | `system`) and applies background styles via `expo-system-ui`. Reusable primitives live in `src/components/ui` (`Button`, `Card`, `TextField`, `AppHeader`, `Badge`, `FilterChip`, `LoadingIndicator`), `feedback` (`EmptyState`, `ErrorState`, `LoadingScreen`, `OfflineBanner`), `plants` (`PlantCard`, `PlantImage`), and `notes` (`NoteCard`). No heavy UI library is used.
- **Curated 56-species catalog:** 56 North American native species (**24 Full sun, 20 Partial sun, 12 Full shade; 8 featured**) with family, description, native region, habitat, bloom season, `sunlight`, `soil`, `water`, and `growing_conditions`, plus 56 bundled local JPGs (with leaf-icon fallback in `PlantImage`). SQLite seeds the catalog on first launch (`ON CONFLICT(id) DO NOTHING`); server pull upserts use `COALESCE(excluded.<care>, plants_local.<care>)` so NULL server care fields never overwrite curated care text.

## Mobile previews

`previews/` contains 14 mobile-viewport screenshots (`390x844` at `@2x`, saved as `780x1688` PNGs) captured from the production web bundle with Playwright:

- `01-home-light.png`, `02-home-bottom.png` — Home dashboard in light theme (hero, sunlight counts, featured cards, shortcuts)
- `03-home-dark.png`, `04-explore-dark.png` — Dark botanical theme on Home and Explore
- `05-explore-light.png`, `06-explore-full-shade.png`, `07-explore-empty.png` — Explore catalogue (56 species, sunlight filter, no-match empty state)
- `08-plant-details-top.png`, `09-plant-details-care.png` — Plant Details hero photo, About, care grid, growing conditions
- `10-note-editor.png`, `12-my-notes.png` — Guest field note editor and My Notes list
- `11-favorites.png`, `13-profile.png`, `14-sign-in-guest.png` — Favourites, Profile appearance/account card, optional sign-in

`previews/preview-results.txt` records the automated mobile preview checks (15/15 passed). To serve a fresh web export locally with the headers `expo-sqlite` requires, serve `Source-Code/dist` with `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: credentialless`, and `Content-Type: application/wasm` for `.wasm` files (or simply run `npm run web` from `Source-Code`).

## Core behavior and invariants

- **Guest browsing + optional sign-in sync:** `(tabs)`, `plants/[plantId]`, and `notes/[noteId]` are public. `Stack.Protected` in `src/app/_layout.tsx` guards only `(auth)` (`guard={!isAuthenticated}`, redirects to `/(tabs)`) and `admin` (`guard={isAuthenticated && role === 'admin'}`, redirects to `/(tabs)`). Guests use a dedicated local namespace (`LOCAL_GUEST_USER_ID` in `src/db/local-user.ts`) for SQLite notes/favorites with `sync_state='synced'` and **zero** `mutation_outbox` rows — guest data never leaves the device. Guests receive 3 starter favorites and 3 sample notes once (`guest_samples_seeded_v1`) so screens aren't empty on first open.
- **Signed-in data isolation & roles:** Supabase Auth email/password sign-in and sign-up. Signed-in users' local data is keyed by their real `user_id`. The backend derives `admin` vs `user` from `profiles.role` — never from a client claim. New accounts default to `user`. Promote an admin with `backend/scripts/bootstrap_admin.py --email ...`.
- **Plants are admin-managed and online-only:** Admin create/update/delete (including the 4 care fields and sunlight selector in `admin/plant-form.tsx`) calls `/admin/plants` directly and requires connectivity (never queued in the offline outbox). Non-admins receive published plants only. Plant deletes are soft-delete tombstones.
- **Notes and favorites are private and offline-first (when signed in):** Notes belong to their owner only (`403` cross-user, `404` nonexistent/deleted). Creates, edits, and deletes write to SQLite immediately and enqueue coalesced rows in `mutation_outbox` (`CHECK (entity_type IN ('note', 'favorite'))`).
- **Sync cycle:** `runSyncCycle` runs **pull -> push (batches of 50, max 5 rounds) -> pull**, deduplicated per user with `activeSyncs`. Auto-sync triggers on sign-in, reconnect (`NetInfo`), app foreground (`AppState`), and manual **"Sync now"** on the **Profile** tab. Only signed-in users sync.
- **Idempotency & retries:** Every outbox row carries a `client_mutation_id`. Server push caches idempotency for `acked` and `conflict` results (never transient `error` results). Transient network/5xx failures back off (`failed`); permanent per-item errors land in `error` and can be **Retried** or **Discarded** from the Profile tab (Discard keeps local note text until edited/deleted, and reverts discarded favorites/deletes to their last synced state).
- **Explicit conflict handling (no silent data loss):** Pushes send `base_updated_at`. When the server version is newer, push returns a per-item `conflict` result with HTTP `200`; the local edit/delete is stored in `note_conflicts` (`local_json` + `server_json`) and surfaced in the note editor. Resolution options:
  - **Keep mine:** rebase onto the server's `updated_at` and push your version (including a reviewed local delete).
  - **Keep server:** adopt the server version and discard the queued local change.
  - **Keep both:** keep the server version on the original note and save your offline version as a new note titled `"<title> (my offline copy)"`.

## Verification

- Backend unit/integration tests: `cd backend; .\.venv\Scripts\python.exe -m pytest -q` — **15 passed** (JWT/dev auth, admin guards, cross-user note isolation `403`/`404`, unpublished draft visibility, tombstones, sync idempotency/conflicts, and plant care fields persistence/sync).
- Mobile static checks: `cd Source-Code; npm run typecheck` (0 errors), `npm run lint` (0 problems), `npx expo-doctor` (20/20 checks passed).
- Bundling: `npx expo export --platform all` bundles Android, iOS, and Web successfully (care columns and curated JSON/images included).
- Cross-layer E2E verification: mobile SQLite schema + repositories + sync engine + `api-client` exercised against a live JWT-mode FastAPI server — **26/26 scenarios passed** (offline compaction, edit/edit and delete/edit conflicts with `keep-mine`/`keep-server`/`keep-both`, in-flight create races, 401 backoff/re-auth, batch 400/422 fallback, non-retryable per-item errors, discard/retry semantics, crash-orphaned `in_flight` recovery, concurrent local writes, draft visibility, curated 56-species local seed, care CRUD/COALESCE sync, catalogue search/sunlight/favorites filters).
- Mobile preview E2E: Playwright (`390x844`, `deviceScaleFactor: 2`, touch enabled) against the production web bundle — **15/15 checks passed**, zero page errors, bundled images loaded and painted, and all 14 PNGs verified with Pillow.

For the current, environment-specific QA and production-build status, including
what was not verified live, see [TESTING_REPORT.md](TESTING_REPORT.md).

EAS Android build profiles are prepared in
[`Source-Code/eas.json`](Source-Code/eas.json). APK/AAB files are not present
because this environment lacks Java, the Android SDK, and authenticated EAS
credentials. Do not treat the Expo export as an APK or AAB.

### Known limitations / not yet verified against live services

- No Android emulator, iOS simulator, or `adb` device is available in this environment; mobile previews above were run on the Expo web target at a mobile viewport (`390x844`).
- `PostgresRepository` (`pg8000`) and Supabase cloud Auth/JWKS are implemented but have **not** been run against a live Supabase project in this environment (no cloud credentials provided); live runs used the in-memory repository and local JWTs.
- With a non-superuser Postgres role, RLS applies; FastAPI enforces ownership/admin checks in code as well.
- `npm audit` reports 3 moderate transitive vulnerabilities in Expo's dependency tree. Do **not** run `npm audit fix --force` — it upgrades Expo/React Native outside SDK-pinned versions and breaks compatibility.
