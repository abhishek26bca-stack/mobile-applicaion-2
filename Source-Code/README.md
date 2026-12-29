# AdultPulse

AdultPulse is a React Native app built with Expo and TypeScript.

## Setup

```powershell
cd Source-Code
npm install
Copy-Item .env.example .env.local
```

Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`.
These are public Expo variables; never place a Supabase service-role secret in the mobile app.
Protect data with Supabase Row Level Security.

```powershell
npm run android
npm run ios
npm run web
```

## Structure

- `src/components/` reusable UI
- `src/config/` environment configuration
- `src/navigation/` navigation setup
- `src/screens/` application screens
- `src/services/` external integrations
- `assets/` application images and icons
