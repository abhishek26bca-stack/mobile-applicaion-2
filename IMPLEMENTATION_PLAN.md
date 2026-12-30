# Native Plant Finder Notes — Implementation Plan

## Status / Scope
- **Phase 1 foundation + Prompts 03–07 mobile product experience implemented and verified** (left uncommitted/unstaged by the agent; the user separately committed the Phase 1 baseline as `c860d90`).
  - Phase 1 (backend & sync): FastAPI service (`backend/`) with SQL migrations `0001_init.sql` (RLS + triggers) and `0002_plant_care_fields.sql`, JWT (`jwks` RS256/ES256 and HS256 secret) and local-only `dev` auth modes, DB-backed `profiles.role` authorization (`require_admin`), plants CRUD (online-only admin writes), private owner-scoped notes, favorites, `/sync/pull` and `/sync/push` (idempotency by `client_mutation_id`, `base_updated_at` conflict detection, soft-delete tombstones, unpublished-draft isolation), and scripts (`migrate.py`, `seed_plants.py`, `bootstrap_admin.py`).
  - Prompt 03 (RN foundation): Expo SDK 58 + strict TypeScript, Expo Router (`src/app/`, typed routes), env config (`EXPO_PUBLIC_*`) with graceful missing-config handling, themed `ErrorBoundary`, `+not-found`, minimal dependencies (added `expo-system-ui` via SDK-compatible tooling).
  - Prompt 04 (botanical design system, light & dark): `lightColors`/`darkColors` palettes in `src/constants/theme.ts` (forest greens, white/soft-sage surfaces), `spacing`, `radius`, `typography`; `ThemeProvider`/`useTheme` (`src/theme/ThemeContext.tsx`, persisted `npf.themeMode.v1` = `light`/`dark`/`system`); reusable `Button`, `Card`, `TextField`, `AppHeader`, `Badge`, `FilterChip`, `LoadingIndicator`, `EmptyState`, `ErrorState`, `LoadingScreen`, `OfflineBanner`, `PlantCard`, `PlantImage`, `NoteCard` — no heavy UI library.
  - Prompt 05 (navigation & screens): 5 bottom tabs — Home (`(tabs)/index.tsx`), Explore Plants (`(tabs)/explore.tsx`, tab label "Explore"), Favourites (`(tabs)/favorites.tsx`), My Notes (`(tabs)/notes.tsx`), Profile (`(tabs)/profile.tsx`) — plus `plants/[plantId]` details and `notes/[noteId]` editor. Legacy `plants.tsx` / `settings.tsx` tabs removed; sync management moved to Profile. Old tab-import paths deleted.
  - Prompt 06 (Home dashboard): app title header with light/dark toggle, welcome hero card, quick search -> Explore, sunlight shortcut cards with live counts (24/20/12), featured native plants carousel (8 curated featured), recently viewed plants (`npf.recentlyViewed.v1`, clearable + placeholder), and 2×2 navigation shortcuts. All buttons wired and verified.
  - Prompt 07 (plant catalogue, 50+ species): 56 curated North American native species (`src/data/curated-plants.json`, IDs `10000000-0000-4000-8000-000000000001`–`...0056`; 24 Full sun, 20 Partial sun, 12 Full shade, 8 featured) with 56 bundled local JPGs (`assets/plants/`, `plant-images.ts`), descriptions, family, native region, habitat, bloom season, and 4 care fields (`sunlight`, `soil`, `water`, `growing_conditions`). SQLite schema v2 adds the 4 care columns; local seed uses `ON CONFLICT(id) DO NOTHING`; server upserts use `COALESCE(excluded.<care>, plants_local.<care>)`. `scripts/seed_plants.py` seeds server Postgres from the same JSON (idempotent).
  - Guest browsing + optional sign-in sync: `(tabs)`, `plants/[plantId]`, `notes/[noteId]` are public. `Stack.Protected` guards only `(auth)` (`guard={!isAuthenticated}`) and `admin` (`guard={isAuthenticated && role === 'admin'}`). Guests use `LOCAL_GUEST_USER_ID` (`src/db/local-user.ts`) for SQLite notes/favorites with `sync_state='synced'` and zero `mutation_outbox` rows, receive 3 starter favorites + 3 starter notes once (`guest_samples_seeded_v1`), and never trigger network sync/fetch. Signed-in notes/favorites remain private per `user_id`, offline-first with coalescing outbox and explicit conflict resolution (`keep-mine`/`keep-server`/`keep-both`) and Profile Retry/Discard.
  - Verified: backend `pytest` **15/15**; mobile `tsc --noEmit` 0 errors, `expo lint` 0 problems, `expo-doctor` 20/20; `expo export --platform all` bundles Android/iOS/Web; **26/26** cross-layer E2E scenarios pass against a live JWT-mode FastAPI server; **15/15** Playwright mobile-viewport (`390x844` @2x) checks pass against the production web bundle with 14 verified PNG screenshots in `previews/` (3 moderate transitive npm audit advisories intentionally left unforced).
  - Still pending external setup: running `PostgresRepository` and Supabase cloud Auth against a live Supabase project (requires `DATABASE_URL` + Supabase credentials), physical-device/emulator QA (none available in this environment), and native/EAS release builds.
- Based on the read-only repository audit (Prompt 01). Original Phase 1 plan approved with authenticated MVP defaults; guest browsing + optional sign-in sync was subsequently adopted for Prompts 03–07.
- Target stack (requested): **React Native + Expo + TypeScript** (mobile), **Python FastAPI** (REST API), **Supabase PostgreSQL** (primary DB), **Supabase Auth** (identity), **SQLite** (on-device offline store).

## Audit Baseline (Pre-Implementation Snapshot)
- Repository is already an **Expo / React Native / TypeScript** starter (`Source-Code/`, `adultpulse`, Expo `~58.1.5`, React Native `0.88.2`, React `19.3.0`, TS `~6.0.3`) with a minimal Supabase client stub (`src/services/supabase.ts`) and env config (`EXPO_PUBLIC_SUPABASE_*`).
- Current navigation uses **React Navigation native stack** (`src/navigation/RootNavigator.tsx`), while `Source-Code/AGENTS.md` instructs **Expo Router** (`src/app/`) — this must be resolved (see Migration).
- No backend exists (`FastAPI` not present). No SQLite/offline layer exists. No domain models/screens for plants/notes.
- Repo template/docs are partially Flutter-oriented (`setup/`, `apk/README.md`, commit skill checks) and must be migrated for the RN+Expo+FastAPI workflow.
- No `node_modules/`, no `ios/`/`android/` directories (managed/CNG). `npm` is available; `bun` is not. Python is not currently on PATH in this shell (required for backend/tooling).
- Git working tree is dirty and `origin` points to a different repo than the prompt-named template; confirm target remote/branch before implementation commits.

---

## 1. Application Architecture

### High-level architecture (mobile-first, offline-first)
```
[Expo RN TS Mobile App]
   |-- UI (screens/components)
   |-- App state/query layer
   |-- Local SQLite (offline cache + outbox)
   |-- Sync service (background/foreground)
   |-- Supabase Auth client (session/JWT)
   |-- REST API client (FastAPI)
            |
            | HTTPS (Bearer Supabase JWT)
            v
      [Python FastAPI Service]
            |-- Auth verification (Supabase JWT/JWKS)
            |-- Authorization (role checks: user/admin)
            |-- Domain services (plants, notes, sync)
            |-- Supabase Postgres access (service role / DB connection)
            v
      [Supabase]
            |-- Auth (users, sessions, JWTs)
            |-- PostgreSQL (system of record)
            |-- Storage (optional: plant images) 
```

### Responsibilities
- **Mobile app (Expo RN TS):** primary UX, local reads/writes, offline queue, optimistic UI, sync triggers, auth session handling.
- **FastAPI (REST):** business rules, validation, authorization, admin-only mutations for catalog, sync/conflict resolution endpoints, audit-safe writes to Postgres.
- **Supabase PostgreSQL:** canonical data store (plants catalog, notes, favorites, profiles/roles, sync metadata).
- **Supabase Auth:** sign-up/sign-in/session refresh/JWT issuance; mobile uses Supabase Auth SDK directly.
- **SQLite (device):** cached plant catalog + user-owned data + pending mutation outbox for offline-first behavior.

### Key design decisions
- **System of record:** Supabase PostgreSQL. SQLite is a local replica/cache + outbox, not authoritative.
- **Auth source of truth:** Supabase Auth. FastAPI does not own passwords; it verifies Supabase JWTs.
- **API style:** versioned REST (`/api/v1/...`), JSON, explicit error schema.
- **Data ownership:** notes/favorites are user-owned; plant catalog is public-readable, admin-managed.
- **Sync model:** pull changes since cursor + push outbox mutations; last-write-wins for simple fields with server timestamps, with conflict records for note text collisions (see Section 8).
- **IDs:** UUIDs for all primary entities (compatible with Supabase/Postgres and offline creation on device).
- **Timestamps:** UTC ISO-8601 in API; `timestamptz` in Postgres; integer epoch ms in SQLite for easy comparisons.

---

## 2. Folder Structure

### Recommended target structure (monorepo within existing template)
```text
Common-Template/
├── IMPLEMENTATION_PLAN.md
├── README.md                         # update for Native Plant Finder Notes
├── opencode.json
├── .github/skills/commit/...
├── apk/                              # mobile release artifacts (RN/EAS build output)
├── assets/
│   └── screenshots/
├── setup/                            # commit workflow / keylogger / agent instructions
├── Source-Code/                      # Expo React Native app (mobile)
│   ├── app.json
│   ├── package.json
│   ├── tsconfig.json
│   ├── index.ts
│   ├── .env.example                  # EXPO_PUBLIC_* only
│   ├── src/
│   │   ├── app/                      # Expo Router routes (target; replaces current navigation/)
│   │   │   ├── _layout.tsx
│   │   │   ├── (auth)/
│   │   │   │   ├── _layout.tsx
│   │   │   │   ├── sign-in.tsx
│   │   │   │   └── sign-up.tsx
│   │   │   ├── (tabs)/
│   │   │   │   ├── _layout.tsx
│   │   │   │   ├── plants/
│   │   │   │   │   ├── index.tsx
│   │   │   │   │   └── [plantId].tsx
│   │   │   │   ├── notes/
│   │   │   │   │   ├── index.tsx
│   │   │   │   │   └── [noteId].tsx
│   │   │   │   ├── favorites.tsx
│   │   │   │   └── settings.tsx
│   │   │   └── (admin)/              # admin-only screens (guarded)
│   │   │       ├── _layout.tsx
│   │   │       ├── plants.tsx
│   │   │       └── plant-form.tsx
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   ├── plants/
│   │   │   ├── notes/
│   │   │   └── feedback/
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── plants/
│   │   │   ├── notes/
│   │   │   ├── favorites/
│   │   │   └── sync/
│   │   ├── services/
│   │   │   ├── supabase.ts           # Supabase auth/client
│   │   │   ├── api-client.ts         # FastAPI REST client
│   │   │   └── storage/
│   │   ├── db/
│   │   │   ├── sqlite.ts             # connection/migrations runner
│   │   │   ├── schema.ts             # table definitions / SQL
│   │   │   ├── repositories/         # plants/notes/favorites/outbox repos
│   │   │   └── migrations/
│   │   ├── sync/
│   │   │   ├── sync-manager.ts
│   │   │   ├── outbox.ts
│   │   │   └── conflict.ts
│   │   ├── hooks/
│   │   ├── lib/                      # utilities (dates, ids, validation)
│   │   ├── types/                    # shared DTO/domain types
│   │   ├── config/
│   │   │   └── env.ts
│   │   └── constants/
│   ├── assets/                       # app-bundled images/icons
│   └── tests/                        # or __tests__ (unit/component)
└── backend/                          # Python FastAPI service
    ├── pyproject.toml                # or requirements.txt
    ├── .env.example                  # server-only secrets (never in mobile app)
    ├── README.md
    ├── app/
    │   ├── main.py
    │   ├── core/
    │   │   ├── config.py
    │   │   ├── security.py           # Supabase JWT verification
    │   │   └── dependencies.py
    │   ├── api/
    │   │   ├── v1/
    │   │   │   ├── router.py
    │   │   │   ├── health.py
    │   │   │   ├── auth_profile.py
    │   │   │   ├── plants.py
    │   │   │   ├── notes.py
    │   │   │   ├── favorites.py
    │   │   │   ├── sync.py
    │   │   │   └── admin_plants.py
    │   ├── models/                   # Pydantic schemas (request/response)
    │   ├── db/
    │   │   ├── client.py             # Postgres/Supabase connection
    │   │   ├── queries/              # SQL or query layer
    │   │   └── migrations/           # SQL migrations (source controlled)
    │   ├── services/
    │   └── tests/
    └── scripts/
```

### Structure notes
- Keep the existing template contract (`Source-Code/` for app, `apk/` for release artifacts, `setup/` for workflow) to minimize churn.
- Add `backend/` as a separate deployable service; do not mix Python backend code into the Expo app.
- If Expo Router migration is deferred, keep `src/navigation/` temporarily but document it as transitional (not recommended; AGENTS requires Router).

---

## 3. Screen Navigation

### Navigation approach
- **Implemented:** Expo Router (file-based) in `src/app/` per `Source-Code/AGENTS.md`, using `Tabs` from `expo-router/js-tabs` and `Stack` with `Stack.Protected`.
- **Guest-friendly auth gate:** `(tabs)`, `plants/[plantId]`, and `notes/[noteId]` are public. `(auth)` uses `Stack.Protected guard={!isAuthenticated}` (`redirectTo="/(tabs)"`); signed-in users visiting auth screens go to tabs.
- **Role gate:** `admin` routes use `Stack.Protected guard={isAuthenticated && role === 'admin'}` (`redirectTo="/(tabs)"`); non-admins are redirected and the FastAPI API remains authoritative (`403`).

### Route map (as implemented)
| Route | Screen | Purpose | Access |
|---|---|---|---|
| `/` (`index.tsx`) | Redirect | Redirects to `/(tabs)` | Public |
| `/(auth)/sign-in` | Sign In | Email/password sign-in (Supabase Auth) + "Continue browsing without an account" | Unauthenticated (`!isAuthenticated`) |
| `/(auth)/sign-up` | Sign Up | Create account + guest continue | Unauthenticated (`!isAuthenticated`) |
| `/(tabs)` (`(tabs)/index.tsx`) | Home | Welcome hero, quick search, sunlight shortcuts (24/20/12), featured plants, recently viewed, 2×2 shortcuts, theme toggle | Public |
| `/(tabs)/explore` | Explore Plants | 56-species searchable catalogue, sunlight & Favourites-only filters, loading/empty/error states | Public |
| `/(tabs)/favorites` | Favourites | Saved plants (guest-local or account-synced) | Public |
| `/(tabs)/notes` | My Notes | User's notes (guest on-device badge or sync/conflict badges) | Public |
| `/(tabs)/profile` | Profile | Appearance (Light/Dark/System), counts, guest sign-in card, or account sync status / "Sync now" / Retry / Discard / sign-out / admin link | Public |
| `/plants/[plantId]` | Plant Details | Hero photo, badges, Favourite/Field note actions, About, Sunlight/Soil/Water/Bloom care grid, Growing conditions, notes for plant | Public |
| `/notes/[noteId]` (`new` or UUID) | Note Editor/Detail | Create/edit/delete a personal plant note; conflict review for signed-in users | Public (owner-scoped locally) |
| `/admin/plants` | Admin Plant Management | List/manage catalog entries (online-only) | Admin only |
| `/admin/plant-form` | Admin Plant Form | Create/edit plant catalog record incl. care fields | Admin only |
| `+not-found` | Not Found | Themed fallback screen | Public |

### Navigation flows
- **Launch:** splash/bootstrap -> open SQLite, run migrations (v2), seed curated 56 catalog (once), seed guest samples (once) -> restore optional Supabase session -> land on Home (`/(tabs)`).
- **Find plant:** Home quick search or sunlight shortcut (or Explore tab directly) -> filtered Explore -> Plant Details -> optionally favorite or add field note.
- **Create note offline:** Plant detail/Notes -> edit note -> save to SQLite (guests: local-only under `LOCAL_GUEST_USER_ID`; signed-in: `sync_state='pending'` + coalesced outbox row -> "Pending sync" -> sync when online).
- **Admin maintenance:** Profile -> Admin (visible only to signed-in `admin` role) -> manage plant catalog online -> API writes Postgres -> signed-in clients pull updates on sync.

### UX states (required)
- Loading, empty, error, offline banner, pending-sync badge, and permission-denied (admin route/API 403).

---

## 4. Database Schema and Relationships

### 4.1 Supabase PostgreSQL (system of record)

#### `profiles`
- `id uuid PK` (matches `auth.users.id`)
- `email text not null`
- `display_name text`
- `role text not null default 'user'` (`user` | `admin`)
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

#### `plants` (catalog)
- `id uuid PK`
- `common_name text not null`
- `scientific_name text not null`
- `family text`
- `description text`
- `native_region text`
- `habitat text`
- `bloom_season text`
- `sunlight text` (added in `0002_plant_care_fields.sql`; e.g. `Full sun`, `Partial sun`, `Full shade`)
- `soil text` (added in `0002_plant_care_fields.sql`)
- `water text` (added in `0002_plant_care_fields.sql`)
- `growing_conditions text` (added in `0002_plant_care_fields.sql`)
- `image_url text` (or Supabase Storage path)
- `is_published boolean not null default true`
- `created_by uuid FK -> profiles.id`
- `updated_by uuid FK -> profiles.id`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `deleted_at timestamptz null` (soft delete for sync)
- Indexes: `(common_name)`, `(scientific_name)`, `(updated_at)`, optional full-text/search index.

#### `plant_notes` (user-owned)
- `id uuid PK`
- `plant_id uuid not null FK -> plants.id`
- `user_id uuid not null FK -> profiles.id`
- `title text`
- `body text not null`
- `location_text text` (optional user observation location)
- `observed_at timestamptz`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `deleted_at timestamptz null` (tombstone for sync)
- `client_mutation_id uuid unique null` (idempotent sync)
- Indexes: `(user_id, updated_at desc)`, `(plant_id, user_id)`, `(client_mutation_id)`.

#### `favorites` (user-owned)
- `user_id uuid not null FK -> profiles.id`
- `plant_id uuid not null FK -> plants.id`
- `created_at timestamptz not null default now()`
- `deleted_at timestamptz null` (tombstone for sync)
- `client_mutation_id uuid unique null`
- PK: `(user_id, plant_id)`
- Indexes: `(user_id, created_at desc)`.

#### `sync_cursors` (optional server-side aid; can also be per-device client state)
- `user_id uuid not null FK -> profiles.id`
- `device_id text not null`
- `last_pulled_at timestamptz not null`
- `updated_at timestamptz not null default now()`
- PK: `(user_id, device_id)`

### Relationships
- `profiles (1) -> (many) plant_notes`
- `profiles (1) -> (many) favorites`
- `plants (1) -> (many) plant_notes`
- `plants (1) -> (many) favorites`
- `profiles (1) -> (many) plants` as creator/updater (admin audit)
- Effective many-to-many: `profiles <-> plants` through `favorites`.

### 4.2 SQLite (on-device mirror + outbox)

Implemented schema is `user_version = 2` (`MIGRATION_001_SQL` + `MIGRATION_002_SQL` in `Source-Code/src/db/schema.ts`). Sync metadata uses `sync_state` (key/value per `user_id`) instead of a separate `is_dirty` flag on plants.

#### Mirror tables
- `plants_local` — mirrors `plants` fields (including `sunlight`, `soil`, `water`, `growing_conditions` added by `MIGRATION_002_SQL` + `idx_plants_local_sunlight`) + `synced_at`; `deleted_at` tombstone column. Seeded once from bundled `curated-plants.json` (`curated_catalog_seeded_v1`).
- `plant_notes_local` — mirrors `plant_notes` + `sync_state` (`synced|pending|conflict|error`), `last_server_updated_at`.
- `favorites_local` — mirrors `favorites` + `sync_state`.
- `profile_local` — minimal current user profile/role cache.

#### Outbox / sync metadata
- `mutation_outbox`
  - `id text PK` (UUID)
  - `entity_type text not null` (`note` | `favorite`) 
  - `entity_id text not null`
  - `operation text not null` (`create` | `update` | `delete`)
  - `payload_json text not null`
  - `client_mutation_id text not null unique`
  - `created_at integer not null`
  - `attempt_count integer not null default 0`
  - `last_error text null`
  - `status text not null` (`pending|in_flight|failed|acked`)

- `sync_state`
  - `key text PK` (e.g., `last_plants_pull_at`, `last_user_pull_at`, `device_id`)
  - `value text not null`

### Data integrity rules
- Postgres enforces FKs, unique constraints, and role checks (via API + RLS/policies where used).
- SQLite enforces basic constraints and acts as write queue durability.
- Soft deletes (`deleted_at`) are used for syncable entities to propagate deletions.

---

## 5. API Endpoints

Base path: `/api/v1` (FastAPI). All responses JSON. Authenticated endpoints require `Authorization: Bearer <supabase_access_token>`.

### Conventions
- Pagination: `limit`, `cursor` (or `offset` for MVP; cursor preferred for sync).
- Filtering: query params (`q`, `region`, `updated_since`).
- Errors: `{ "error": { "code": "...", "message": "...", "details": ... } }`
- Idempotency: mutating sync-capable endpoints accept `clientMutationId`.

### Health / meta
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/health` | No | Service health/readiness |

### Profile / session context
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/me` | User | Return current profile/role (creates profile on first login if missing) |
| PATCH | `/me` | User | Update display name |

### Plants (catalog)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/plants` | User | List published plants (search/filter/paginate; supports `updated_since` for sync) |
| GET | `/plants/{plantId}` | User | Get plant detail |
| POST | `/admin/plants` | Admin | Create plant |
| PUT | `/admin/plants/{plantId}` | Admin | Update plant |
| DELETE | `/admin/plants/{plantId}` | Admin | Soft-delete plant |

### Notes (user-owned)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/notes` | User | List current user's notes (supports `updated_since`, `plantId`) |
| GET | `/notes/{noteId}` | User | Get one note (owner only) |
| POST | `/notes` | User | Create note |
| PUT | `/notes/{noteId}` | User | Update note (owner only) |
| DELETE | `/notes/{noteId}` | User | Soft-delete note (owner only) |

### Favorites (user-owned)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/favorites` | User | List current user's favorites |
| POST | `/favorites` | User | Add favorite (`plantId`, `clientMutationId`) |
| DELETE | `/favorites/{plantId}` | User | Remove favorite (soft-delete/tombstone) |

### Sync (offline-first support)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/sync/pull` | User | Return server changes since cursor (`plants`, `notes`, `favorites`, `serverTime`, `nextCursor`) |
| POST | `/sync/push` | User | Apply batched outbox mutations idempotently; returns per-item ack/conflict/error |

### Admin / governance (optional but recommended)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/admin/users` | Admin | List users/roles (minimal) |
| PATCH | `/admin/users/{userId}/role` | Admin | Promote/demote role (guarded) |

---

## 6. Authentication and Authorization

### Authentication
- **Provider:** Supabase Auth (email/password for MVP; extensible to OAuth later).
- **Mobile flow:**
  1. User signs in/up via Supabase Auth SDK.
  2. App receives session (access token + refresh token).
  3. App stores session securely (Expo SecureStore for token material / Supabase storage adapter as appropriate for SDK version).
  4. App attaches access token to FastAPI requests.
- **Backend verification:** FastAPI validates JWT signature/issuer/audience/expiry using Supabase project JWKS/config; extracts `sub` (user id) and email claims.
- **Profile bootstrap:** on first authenticated API call (`GET /me`), create `profiles` row if absent with default role `user`.

### Authorization
- **Roles:** `user` (default), `admin`.
- **Enforcement layers:**
  - **FastAPI (primary for API):** dependency-based guards (`get_current_user`, `require_admin`).
  - **Postgres/RLS (defense in depth):** policies for user-owned tables (`plant_notes`, `favorites`, `profiles` self-access); admin catalog writes restricted.
  - **Mobile UI (convenience only):** hide/guard admin routes; never trust client for authorization.
- **Access rules:**
  - Plants catalog: authenticated read (or public read if product chooses); create/update/delete admin only.
  - Notes: owner-only CRUD.
  - Favorites: owner-only CRUD.
  - Role changes: admin only, audited, cannot remove last admin (service rule).

### Security requirements
- Only `EXPO_PUBLIC_*` values in mobile env (Supabase URL/anon key). No service-role key in app.
- FastAPI secrets (DB/service keys/JWT config) in server env only.
- HTTPS only; validate all inputs (Pydantic / request schemas).
- Rate-limit auth-sensitive and mutation endpoints (gateway/FastAPI middleware).
- Log authz failures without sensitive payloads.

---

## 7. Offline-First Strategy

### Principle
Local SQLite is the **primary read source** for the UI; network is used to sync and refresh. The app must remain usable for browsing cached plants and managing personal notes/favorites without connectivity.

### What works offline
- Browse/search/filter previously synced plant catalog.
- View plant details already cached.
- Create/edit/delete personal notes (queued).
- Add/remove favorites (queued).
- View sync status (last sync time, pending changes, errors).

### What requires connectivity
- Sign-in/sign-up and token refresh (existing session may allow limited offline access if already authenticated; policy to confirm).
- First-time catalog load (if no cache).
- Admin catalog mutations (recommended online-only).
- Pull/push synchronization.

### Local data strategy
- **On app start:** open SQLite, run migrations, render from local cache immediately.
- **On login:** bootstrap profile and trigger initial sync.
- **Reads:** query SQLite repositories; UI subscribes to local state/query cache.
- **Writes (notes/favorites):** write to local entity table in a transaction + append `mutation_outbox` record + mark `sync_state=pending`.
- **Deletes:** soft-delete locally (`deleted_at` set) and enqueue delete mutation.
- **Images:** cache remote image URLs via Expo image caching; optionally prefetch featured images on Wi-Fi (later).

### Network awareness
- Detect connectivity (`@react-native-community/netinfo` or Expo equivalent; verify SDK-compatible package at implementation).
- Auto-sync on reconnect, app foreground, manual "Sync now", and after successful local mutation (debounced).

---

## 8. Synchronization Workflow

### Sync entities and order
1. **Pull plants** (public/admin-managed catalog) — server to device.
2. **Push local outbox** (notes/favorites mutations) — device to server, idempotent.
3. **Pull user data** (notes/favorites) — server to device reconciliation.

(Plants first ensures note/favorite references resolve.)

### Pull workflow
1. Client reads `last_pull_cursor` (per dataset) from `sync_state`.
2. Client calls `POST /api/v1/sync/pull` with `{ deviceId, cursors, limit }`.
3. Server returns changed rows where `updated_at > cursor` (including soft-deleted tombstones), `serverTime`, and next cursors.
4. Client upserts rows into SQLite in a transaction; applies tombstones (`deleted_at` -> remove/hide locally).
5. Client saves next cursors only after successful transaction commit.

### Push workflow
1. Client reads pending `mutation_outbox` rows in order.
2. Client batches to `POST /api/v1/sync/push` with `clientMutationId`, entity type/id, operation, payload, `baseUpdatedAt`.
3. Server validates auth/ownership/role and applies idempotently:
   - unknown `clientMutationId` -> apply and store result.
   - seen `clientMutationId` -> return prior ack (no duplicate write).
4. Server responds per item: `acked`, `conflict`, or `error`.
5. Client marks acked outbox rows done; updates local records with server timestamps/IDs.

### Conflict handling (MVP-safe)
- **Catalog (plants):** server-wins; admin-managed online.
- **Favorites:** last-write-wins / set-union semantics (add/remove by timestamp + tombstone).
- **Notes:** detect conflict when `baseUpdatedAt` < server `updated_at` and payload differs.
  - MVP resolution: keep both by creating `conflict_copy` local note (or mark note `conflict` and require user review); never silently lose user text.
  - UI shows conflict badge and lets user choose "Keep mine / Keep server / Merge manually".
- **Deletes vs edits:** tombstone with latest `updated_at` wins; conflicted edit creates a conflict copy for review.

### Reliability rules
- Idempotent mutations (`clientMutationId` required).
- Transactional local apply/push-ack updates.
- Exponential backoff for transient failures; no retry loop on 4xx validation/auth errors.
- Bounded batch size (e.g., 50 mutations/pull page).
- Sync lock to prevent concurrent runs.
- Server timestamps are authoritative.

---

## 9. Admin Permissions

### Admin capabilities
- Create, edit, publish/unpublish, and soft-delete plant catalog entries.
- View basic user list and role assignment (if admin UI included in MVP).
- Trigger/verify catalog data quality (non-destructive operational actions).

### Admin restrictions
- Admins cannot read or modify other users' private notes unless an explicit support policy is approved later (default: **no access**).
- Admin actions must be authenticated + role-authorized on the API.
- Role escalation only through controlled admin endpoint or Supabase dashboard/bootstrap SQL (documented ops procedure).

### Permission matrix
| Action | User | Admin |
|---|---|---:|
| Sign in / manage own profile | Yes | Yes |
| View published plants | Yes | Yes |
| Create/edit/delete plant catalog | No | Yes |
| Create/edit/delete own notes | Yes | Yes |
| View others' notes | No | No (default) |
| Manage own favorites | Yes | Yes |
| Change roles | No | Yes (controlled) |

### Admin bootstrap / operations
- First admin set manually in Supabase/Postgres by trusted operator (SQL migration/seed step documented in backend setup).
- All admin API endpoints return `403` for non-admins and `401` for missing/invalid auth.
- Audit fields on plant records: `created_by`, `updated_by`, timestamps.

---

## 10. Testing Strategy

### Mobile (Expo RN TS)
- **Static checks:** `npm run typecheck` (`tsc --noEmit`); add `lint` script and run Expo lint per project standard.
- **Unit tests (Jest):** utilities, env parsing, sync conflict resolver, repository mapping, outbox logic.
- **Component tests (React Native Testing Library):** Status/empty/error states, note editor validation, plant list filtering, auth guards.
- **Integration tests:** SQLite repository + migration tests; sync manager tests with mocked API.
- **E2E (smoke, device/simulator):** sign-in, browse plants, create note offline, reconnect/sync, admin plant CRUD (admin account). Tooling to confirm during implementation (Maestro/Detox depending on environment).

### Backend (FastAPI)
- **Unit tests (pytest):** schema validation, auth dependency, role guards, sync merge/idempotency logic.
- **API integration tests (pytest + TestClient/httpx):** endpoint contracts, authz (`401/403`), CRUD, pagination/filtering, sync pull/push.
- **DB tests:** migration apply/rollback smoke (or forward-only migration verification), constraint/FK behavior, soft-delete/tombstone behavior.
- **Security checks:** ensure no secrets logged, invalid JWT rejected, owner/admin boundaries enforced.

### Contract / cross-layer
- Shared API contract (OpenAPI from FastAPI) reviewed against mobile TS types.
- Sync contract tests: outbox payloads replay safely (idempotency) and conflict responses handled.
- Seeded test fixtures for plants/users/notes.

### Manual QA checklist (pre-release)
- Fresh install online, login, initial sync.
- Airplane mode: browse cached plants, create/edit/delete note, favorite/unfavorite.
- Reconnect: pending mutations sync, no duplicates.
- Token expiry/refresh.
- Admin vs non-admin access.
- Empty/error/offline UI states on Android and iOS.

### CI/CD gates (target)
- Mobile: install, typecheck, lint, tests.
- Backend: install, lint/format check (ruff/black if adopted), pytest.
- Block merge/release on failing checks.

---

## Framework Migration Requirements

### 1) Template/documentation migration (Flutter -> Expo/RN reality)
- Update `setup/README.md`, `apk/README.md`, `assets/README.md`, and commit skill checklist to reflect **Expo/React Native** workflow (remove/replace Flutter-specific commands/checks where inappropriate).
- Keep the commit safety workflow intact (read-only audit, explicit confirmation, staged-only commit, separate changelog commit, no secrets/log contents).
- Create root `CHANGELOG.md` and `setup/keylogger/Windows/logs/.gitkeep` (or update workflow expectations) so commit tooling is consistent.
- Confirm intended Git `origin` remote (currently points to a personal repo, not the prompt-named template repo) before any push.

### 2) Mobile app identity and structure migration
- Rename product identity from **AdultPulse** to **Native Plant Finder Notes** in `app.json`, `package.json`, `README`s, and UI copy.
- Preserve `Source-Code/` as the app root; restructure internals to the target folder layout.
- Add missing app scripts/tooling conventions (`lint`, test setup) and align with Expo SDK 58 docs at implementation time.

### 3) Navigation migration (required decision)
- **Current:** React Navigation native stack (`App.tsx`, `src/navigation/*`).
- **AGENTS requirement:** Expo Router routes in `src/app/`.
- **Planned migration:** adopt **Expo Router** as the canonical navigation (aligns with project rules and file-based routing). 
  - Install/configure Expo Router per SDK 58 docs.
  - Move entry/routing to `src/app/_layout.tsx` and route groups.
  - Remove legacy `src/navigation/RootNavigator.tsx` after parity.
  - Update tests/docs accordingly.
- **If deferred (not recommended):** explicitly update `Source-Code/AGENTS.md` and project convention; keep React Navigation consistently. This requires owner approval because it conflicts with existing agent instructions.

### 4) Backend introduction (new)
- Add `backend/` FastAPI service with Python tooling (`pyproject.toml`/venv), env config, and Supabase Postgres connectivity.
- Define SQL migrations for schema in Section 4 and seed/bootstrap process for first admin.
- Add OpenAPI contract and local run instructions.

### 5) Data/auth/offline migration
- Expand Supabase usage from simple client stub to full Auth session lifecycle + API token injection.
- Introduce SQLite (`expo-sqlite` or SDK-recommended package; verify SDK 58 compatibility before install) with migrations and repositories.
- Implement sync/outbox layer and conflict UI states.
- Ensure no secrets are stored in mobile source; server-only keys live in backend env.

### 6) Environment/dependency prerequisites
- Install Node dependencies in `Source-Code/` (`npm install`) before development.
- Ensure Python 3.11+ and virtualenv tooling are available for FastAPI.
- Verify Expo/EAS CLI workflow for builds; generate native projects only via Expo/CNG flow when needed.
- Do not install packages with `npm install <pkg>` blindly; use `npx expo install <pkg>` for Expo-compatible mobile deps.

### 7) Delivery sequencing (implementation order)
1. Confirm stack decisions (Expo Router adoption, auth session policy, offline conflict policy).
2. Scaffold backend + DB migrations + auth verification.
3. Migrate mobile shell (rename app, router, env/config, API client).
4. Implement plants catalog (read) + local cache.
5. Implement notes/favorites local-first + sync.
6. Implement admin catalog management.
7. Add tests, QA pass, and build/release artifacts.

## Assumptions / Open Decisions (for approval)
- MVP assumes authenticated users (including read access) to simplify ownership/sync; public plant browsing can be added later.
- Notes are private to the owner by default.
- Admin catalog edits are online-only in MVP; user notes/favorites support offline creation/edit/delete.
- Conflict UX for notes will be explicit (no silent data loss).
- "Native Plant Finder Notes" naming/branding is the target product name for this codebase.

**Approval gate:** satisfied — user approved Phase 1 implementation with the defaults above. Remaining items above are follow-up phases.