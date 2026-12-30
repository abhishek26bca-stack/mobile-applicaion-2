# Native Plant Finder Notes - Testing and Production Readiness Report

**Report date:** 2026-12-30

This report records only checks that were executed in this environment.
No live Supabase project, native emulator/device, or EAS build credentials were
provided.

## Automated verification

| Check | Result | Evidence |
| --- | --- | --- |
| Expo SDK/dependency diagnostics | PASS | `npx expo-doctor`: 20/20 checks passed |
| TypeScript | PASS | `npm run typecheck`: exit 0 |
| ESLint | PASS | `npm run lint`: exit 0 |
| Backend unit/integration tests | PASS | 16 tests passed |
| Production Expo export | PASS | Android, iOS, and web bundles exported successfully to `Source-Code/dist` |
| Diff whitespace check | PASS | `git diff --check`: exit 0 |

## Functional QA status

| Area | Status | Notes |
| --- | --- | --- |
| Application startup | PARTIAL | Production export succeeded; native runtime was not launched |
| Navigation | PARTIAL | Routes are present and bundled; no native/emulator interaction test was available |
| Search | AUTOMATED/PARTIAL | Local SQL search test report exists with 17 passing groups |
| Plant filtering | AUTOMATED/PARTIAL | Combined filter tests and randomized local predicate checks exist |
| Plant details | PARTIAL | Route bundled and prior mobile preview images exist; no fresh interactive run |
| Favourites | PARTIAL | Repository implementation and automated cross-layer report exist; no fresh interactive run |
| Personal notes | PARTIAL | Repository implementation and automated cross-layer report exist; no fresh interactive run |
| Authentication | NOT VERIFIED LIVE | Supabase configuration and real account/session workflow require cloud credentials |
| Backend APIs | PARTIAL | 16 in-memory TestClient tests pass; no live deployed server test |
| Database permissions | NOT VERIFIED LIVE | RLS migrations exist; live Supabase/Postgres permissions require cloud credentials |
| Offline storage | PARTIAL | SQLite implementation exists; no native-device restart test was available |
| Synchronization | PARTIAL | Existing automated cross-layer report covers sync scenarios; no live Supabase run |

## Mobile preview evidence

Existing screenshots in `previews/` were generated from the production web
bundle at a mobile viewport. They are visual evidence only and do not substitute
for Android/native-device testing.

## Backend configuration

- FastAPI is configured with JWT verification and a development-header mode.
- Local test mode used the in-memory repository.
- `DATABASE_URL`, Supabase URL, JWT/JWKS settings, and credentials were not
  provided, so no live PostgreSQL or Supabase Auth verification was performed.
- Server-side secrets must remain outside the Expo client and source control.

## Native build status

Native Android APK/AAB generation was **not successful** and no artifact was
fabricated.

The environment did not provide:

- Java runtime
- Android SDK or ADB
- An authenticated Expo/EAS account
- EAS project credentials

EAS configuration was prepared in `Source-Code/eas.json`. Android application
identification was added to `Source-Code/app.json`.

## Git history

At report generation, the current repository commit was:

- `f86997d` — initial commit

Recent history also contains `f04f629`, `c860d90`, `25fcb5d`, `5a68b0b`, and
`3d6546c`.

## Release blocker summary

Before publishing, a maintainer must:

1. Provide and verify real Supabase credentials.
2. Apply migrations and verify RLS policies against live Postgres.
3. Run authentication, protected-route, database permission, sync, and restart
   persistence tests against live services.
4. Run the Android build using EAS or a configured local Android toolchain.
5. Install and smoke-test the generated APK and AAB.
6. Copy verified artifacts into `apk/` and record SHA-256 hashes.
