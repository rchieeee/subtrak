# Subtrak

A privacy-first subscription tracker built with Expo (SDK 58), React Native, TypeScript, and Expo Router. Runs as a static web PWA (desktop & mobile browsers) and on iOS, iPadOS, and Android via Expo Go or EAS builds.

## Requirements

- **Node.js 22+** (Node 24 LTS recommended; plain Node runs the admin server and script tests)
- **npm 10+**
- Optional for `npm run test:e2e`: Google Chrome, Microsoft Edge, or Chromium installed locally (or set `CHROME_PATH`)

## Quick Start

```bash
npm install
npx expo start --web        # Web dev server at http://localhost:8081
```

To test on an iPhone, iPad, or Android device on the same Wi-Fi:

```bash
npx expo start              # Scan the QR code with Expo Go (SDK 58)
```

## Scripts & Verification

```bash
npm run typecheck           # TypeScript check (tsc --noEmit)
npm run lint                # ESLint via Expo (expo lint)
npm test                    # Unit tests (Jest — 24 suites)
npm run test:scripts        # Admin server, Trak sounds, email & PGlite SQL tests (14 suites)
npx expo-doctor             # Verify Expo SDK 58 package compatibility (20/20 checks)
npm run build:web           # Export static production web app to dist/
npm run build:apk           # Build installable Android .apk via Expo EAS (free Expo account)
npm run test:e2e            # End-to-end Chrome CDP suite against dist/
```

## Owner Tools (PC & Phone)

- **Phone / Mobile Web:** Open `https://getsubtrak.vercel.app/app/admin` and sign in with your owner email (`private.admins` in Supabase) to approve/reject GCash payments, search buyers, and sync live server prices from your phone. Zero secrets ship in the app; Postgres enforces `private.is_admin()`.
- **Local Computer Only:**

```bash
npm run admin               # Tabbed Owner admin UI & local practice server (127.0.0.1:4000)
npm run license -- help     # Ed25519 offline license key CLI
npm run sounds              # Re-synthesize Trak's WAV sound files from scripts/sounds/synth.mjs
```

- **Android APK releases:** Run `npm run build:apk` (`npx eas-cli@latest build --platform android --profile preview`), download the signed `.apk` from Expo EAS, attach it to a GitHub Release at `github.com/rchieeee/subtrak/releases`, and set `androidApkUrl` in `src/config/downloads.ts`.
- **Optional Web Push (iOS Home Screen & Desktop PWAs):** Run `supabase/push-setup.sql`, deploy `supabase/functions/send-renewal-push`, and add your public VAPID key to `src/config/notifications.ts` (see [supabase/README.md](supabase/README.md)).

- **Supabase setup** (optional accounts, cloud sync, and shared Trak pet counter): follow [supabase/README.md](supabase/README.md).
- **Design system & UI tokens**: see [DESIGN.md](DESIGN.md).
- **User & Owner guide**: see [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

## Environment Variables

Subtrak does not require any `.env` file or API secrets to install, run, build, or test. Public Supabase project settings live in `src/config/backend.ts` (publishable key only — never a `service_role` or secret key). See [.env.example](.env.example) for optional local developer overrides (`SUBTRAK_ADMIN_PORT`, `CHROME_PATH`, `EXPO_NO_TELEMETRY`).

## Release & Rollback (v1.0.0)

- **Version:** `1.0.0` (tracked in `package.json` and `app.json`).
- **Web deployment (Vercel):** `vercel.json` runs `npx expo export --platform web` and publishes `dist/` with clean URLs, service-worker headers, and HTTP security headers.
- **Rollback (Web / Vercel):** In the Vercel dashboard (**Deployments**), select the previous production deployment and click **Promote to Production** (instant rollback without rebuilding), or check out the previous git tag/commit and redeploy:
  ```bash
  git checkout <previous-commit-or-tag>
  npx expo export --platform web --clear
  ```
- **Rollback (Native / EAS):** Publish an OTA update from the previous commit (`npx eas-cli@latest update`) or promote the previous store/internal build in Expo EAS.
- **User Data Safety:** All user subscriptions are stored locally under `subtrak-storage-v1` and can be exported/restored anytime via **Settings → Your data → Download/Export backup** and **Import backup** (`.json`).
