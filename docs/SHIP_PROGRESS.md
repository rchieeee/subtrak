# Subtrak — Ship-Ready Progress

**Branch:** `ship-ready` (baseline commit `dbf57ea`, branched cleanly off `main` `ca1030f`)  
**Current Phase:** Phase 1 complete — **Waiting for owner approval** before starting Phase 2–9  
**Next Step:** Review and approve the Phase 1 Implementation Plan, including the approval decisions table.

---

## Project Brief

- **Product:** **Subtrak**, a privacy-first subscription tracker that helps people see what they pay for, what charges next, and which free trials are about to bill.
- **Core user flow:** Add subscriptions (from 62 built-in templates with real official icons or custom entries), view monthly/yearly spend and upcoming renewals/trials, track "worth it" usage check-ins, add `.ics` calendar reminders, mark subscriptions cancelled to track money kept, and export/import `.json` backups.
- **User roles:**
  - `R-01` **Free / Local User** — tracks up to 3 active subscriptions locally on device (no account required).
  - `R-02` **Plus / Pro Subscriber** — unlocks unlimited active subscriptions, `.csv` export (Plus), Away mode, and 1-year `.ics` calendar export (Pro) via Ed25519 license key or optional signed-in Supabase account + GCash QR Ph payment.
  - `R-03` **Owner / Admin** — manages payments, Ed25519 license keys, prices/launch offers, and Trak's voice from the local-only admin web UI (`npm run admin`).
- **Tech stack:** Expo SDK 58 (`expo` 58.1.3), React Native 0.88.2, React 19.3, TypeScript 6, Expo Router (static web + native iOS/Android), Zustand 5, Reanimated 4 + Worklets, `react-native-svg`, `expo-blur`, `expo-audio`, `expo-file-system`, `expo-document-picker`, `expo-sharing`, TweetNaCl Ed25519, optional Supabase Postgres + Auth OTP (`supabase/setup.sql`), static web deployment on Vercel (`vercel.json`).
- **Supported devices:** iPhone, iPad, Android phones/tablets (Expo Go & EAS builds), and Desktop/Mobile Web PWA (`320px`–`1920px+`, light & dark mode).
- **Mascot:** **Trak** (minimalist black cat with green/orange collar charm) in two synchronized vector components: `SubtrakMascot` and `PeekingTrak`, rigged in `src/components/trak/` with synthesized Web/Native sounds (`scripts/sounds/synth.mjs`).
- **What must not change:**
  - Owner's landing hero copy (`"Know before a subscription hits your card."` and its sentence).
  - Standing design & logic rules in `AGENTS.md` and `DESIGN.md` (system fonts, `useTheme().colors`, `formatFriendlyDate()`, `goBackOr()`, `DateField`, trial helpers in `src/lib/money.ts`, no gradients/glows/web fonts/fake data, no paid services added without approval).
  - Persisted storage schema (`subtrak-storage-v1`) compatibility.
  - `main` branch remains untouched until approved.

---

## Baseline Commands & Results (Phase 0)

| Command | Result | Evidence |
| --- | --- | --- |
| `npx tsc --noEmit` | Pass (`0` errors) | Baseline verified on `dbf57ea` |
| `npx expo lint` | Pass (`0` errors, `0` warnings) | Baseline verified on `dbf57ea` |
| `npm test` | Pass (`20/20` suites, `171/171` tests) | Baseline verified on `dbf57ea` |
| `npm run test:scripts` | Pass (`14/14` suites, `57/57` tests incl. PGlite SQL & admin tests) | Baseline verified on `dbf57ea` |
| `npx expo export --platform web --clear` | Pass (`16` static routes exported to `dist/`) | Baseline verified on `dbf57ea` |
| `npx expo-doctor` | **19/20 passed, 1 failed** | 5 SDK 58 packages slightly behind (`expo`, `expo-router`, `expo-blur`, `expo-linking`, `@expo/ui`) |
| `npm audit` | 0 critical, **2 high**, 22 moderate, 1 low | High findings are transitive `css-select` / `domutils` inside `react-native-svg` (unused for untrusted XML) |
| Secret & git-history scan | Pass (`0` secrets leaked) | Only comments/guards refusing `service_role`/`sb_secret_` and external `license-secret.json` path |
| Before screenshots (`360px`–`1920px`, Light/Dark) | 37 screenshots captured | `0` horizontal overflow (incl. 200% zoom), `0` broken images, `0` console errors/warnings/exceptions |
| Live Supabase probe (`hzqkfojridutynwggwhz`) | Partial | `subtrak_health` `200 OK`; `pet_trak` `404` (`setup.sql` not re-run since pet counter) |

Before screenshots saved at:
`C:/Users/chi/.gemini/antigravity/brain/8ff12efd-fc0d-40f3-ac1c-9efd1311fb10/ship-ready/before/`

---

## Complete System Inventory & Status (Phase 1)

### Screens & Modals

| ID | Screen / Modal | Status | Evidence / Findings |
| --- | --- | --- | --- |
| `S-01` | Landing (`/`) | Working | Hero, interactive Trak + pet counter, calculator, real UI previews, Privacy link verified (`360px`–`1920px`). Shared pet count blocked until live `setup.sql` re-run. |
| `S-02` | Privacy (`/privacy`) | Verified | Responsive light/dark (`320px`–`1280px`), linked from Landing, Settings, Account. Add to `sw.js` offline precache. |
| `S-03` | First-Run Onboarding (`/app`, empty) | **Broken** (UX/Layout) | `02-onboarding-360-light.png`: (1) Floating `Start tracking` frosted dock stacks directly on top of the floating frosted tab bar (glass-on-glass covering tiles); (2) 7-currency `SegmentedControl` clips `AUD` to `A` at `360px`. |
| `S-04` | Overview (`/app`, populated) | Working | PeekingTrak + CycleArcCard + Coming up + By category clean across `393px`–`1920px` light/dark. Desktop active nav pill has extra hairline border vs mobile pill. |
| `S-05` | Subscriptions (`/app/subscriptions`) | Working | Search, status segmented control, sort cycle, dynamic category pills, empty states clean. |
| `S-06` | Calendar (`/app/calendar`) | Working | Month grid with official icons, trial rings, day filter, `.ics` reminder bell, 2-col iPad/Desktop layout clean. |
| `S-07` | Settings (`/app/settings`) | Working | Savings summary, plan/license key, currency picker, theme, Trak sounds, payment methods, export/import backup, CSV/ICS, privacy, delete-all + Undo clean. |
| `S-08` | Add / Edit Subscription (`/app/add`) | **Unfinished** (Visual polish) | Template picker + custom form + deep-link edit work. Visual defects in `393-dark-add.png`: header `"Add subscription"` shifted left when `Save` hidden; category chips use bordered rectangles instead of `DESIGN.md` borderless capsules. |
| `S-09` | Subscription Detail (`/app/detail`) | Working | Summary card, `.ics` reminder card, Worth-It check-in, Cancel assist, Price history, Mark as cancelled + Undo clean. |
| `S-10` | Away Mode (`/app/away`) | Working | Pro gate + date range picker (`DateField`) + upcoming charge list verified in tests & screenshots. |
| `S-11` | Account (`/app/account`) | Working | Clean fallback when `ACCOUNTS_ON` is false; minor copy mismatch says `"Export backup"` instead of `"Download backup"` on web. Full live Supabase OTP flow blocked on owner SMTP setup. |
| `S-12` | Not Found (`/+not-found`) | **Unfinished** (Polish) | Uses `"Open tracker"` instead of `"Open Subtrak"`, `13pt` body subtitle instead of `15pt`, and `404` missing `TABULAR_NUMS`. |
| `M-01` | `PlansSheet` | Working | Radio selection, server quote hook, QR Ph step, order code, license key input. |
| `M-02` | `ImportBackupSheet` | Verified | File picker + paste fallback + validation error + preview + restore + Undo verified E2E. |
| `M-03` | `CurrencyPickerSheet` | Working | Searchable/grouped currency checklist sheet. |
| `M-04` | `CancelSuccessModal` | Working | Celebratory Trak + annual savings readout. |
| `M-05` | `InstallGuideModal` | Working | Honest iOS Safari / Android Chrome / Desktop PWA install instructions. |
| `M-06` | `AlertDialog` & `ToastStack` | Verified | Accessible dialogs + React 19 safe multi-toast Undo refs. |

### Core Features & Infrastructure

| ID | Feature / Component | Status | Evidence / Findings |
| --- | --- | --- | --- |
| `F-01` | Local persistence (`subtrak-storage-v1`) | Verified | Zustand persist + `useSubscriptionStore.test.ts` + E2E reload tests. |
| `F-02` | Currency conversion & trial/charge math | Verified | `money.test.ts`, `away.test.ts`, `calendarInsights.test.ts` pass; fixed-rate disclaimer shown honestly. |
| `F-03` | Free plan 3-active limit + Ed25519 license verification | Verified | `entitlements.test.ts`, `license.test.ts`, `payments.test.ts`, E2E landing/onboarding/reactivate cap checks pass. |
| `F-04` | JSON Backup Export & Import (with Undo) | Verified | `backup.test.ts` + E2E invalid/valid/restore/Undo pass. Native iOS/Android picker/share requires physical device verification. |
| `F-05` | CSV & `.ics` Calendar Exports (Web + Native Share) | Working | Web download + pure generator tests (`exportCsv.test.ts`, `calendarAlert.test.ts`) pass. Native OS share sheet untested on physical device. |
| `F-06` | Liquid Glass / `FrostedSurface` | **Unfinished** | Missing `@supports not (backdrop-filter)` solid fallback and `@media (prefers-reduced-transparency: reduce)` / `(prefers-contrast: more)` opaque fallback on web; dark-mode `focus-visible` uses `#248A3D` (4.4:1) instead of `#30D158` (10.6:1). |
| `F-07` | Trak Mascot Life & Sounds | **Unfinished** | Rig, 6 moods, gaze, tap/hold/wake/cheer, synthesized WAVs all pass tests; however `useTrakLife` timers & CSS loops keep running when browser tab is hidden or mobile app is backgrounded. |
| `F-08` | PWA Service Worker & Web Headers | **Unfinished** | `sw.js` omits `/privacy` from precache; `vercel.json` lacks security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`). |
| `F-09` | Repo Docs (`README.md`, `USER_GUIDE.md`, Release/Rollback) | **Missing** | No root `README.md` or `docs/USER_GUIDE.md`; clean-clone install cannot follow README yet. |
| `F-10` | Committed Automated E2E Suite & Lighthouse Audit | **Missing** | E2E scripts live only in temp scratch; no `npm run test:e2e`, no 1,000-record/adversarial/offline/keyboard suite, no Lighthouse baseline yet. |
| `F-11` | Local Admin & Practice Server (`npm run admin`) | Verified | `scripts/tests/admin.test.mjs`, `sounds.test.mjs`, `email.test.mjs` pass (57/57); loopback-only, timing-safe token, strict CSP. |

### Database Tables, RPCs & Integrations

| ID | Resource | Status | Evidence / Findings |
| --- | --- | --- | --- |
| `DB-01`..`DB-06` | `private.settings`, `private.admins`, `private.payments`, `private.plan_periods`, `private.lists`, `private.trak_pets` | Verified (SQL) / **Blocked** (Live deploy) | All 6 tables tested in PGlite (`supabase.test.mjs`), RLS locked with zero public access. On live `hzqkfojridutynwggwhz`, `setup.sql` must be re-run by owner to add `trak_pets` / `pet_trak`. |
| `E-01`..`E-10` | Supabase RPCs (`get_account`, `submit_payment`, `get_list`, `put_list`, `delete_my_account`, `admin_overview`, `admin_decide_payment`, `admin_set_prices`, `subtrak_health`, `pet_trak`) | Verified (SQL) / **Blocked** (Live deploy) | Tested in `supabase.test.mjs` (auth checks, race locks, server quotes, list privacy). Live probe: `subtrak_health` `200`, `pet_trak` `404`. |
| `E-11`..`E-21` | Local Admin & Practice HTTP routes (`/admin-api/*`, `/mock-api/*`) | Verified | Loopback host check (`421`), origin check (`403`), timing-safe token (`401`), strict CSP, tested in `admin.test.mjs`. |
| `I-01` | Supabase Auth (6-digit Email OTP) | **Blocked** (Owner dashboard) | Requires owner to configure Gmail custom SMTP + paste `supabase/email/sign-in-code.html` + insert admin email + sync prices, then flip `publicSignIn: true`. |
| `I-02` | GCash QR Ph manual receipt link (`receiptUrl`) | **Blocked** (Owner choice) | Optional if using Supabase account payments only; currently blank in `src/config/payments.ts`. |
| `I-03` | Expo SDK 58 Dependencies (`expo-doctor`) | **Broken** (Minor/Patch) | 5 packages behind SDK 58 expected patch/minor (`@expo/ui`, `expo`, `expo-blur`, `expo-linking`, `expo-router`). |
| `I-04` | WebKit / Firefox Cross-Browser Testing | **Blocked** (Environment) | Only Google Chrome is installed on this Windows host (no Firefox/Edge/WebKit). Can run Chromium E2E + Lighthouse locally; WebKit/Firefox noted for manual verification unless Playwright browsers are approved to install. |
| `I-05` | Physical iOS / Android Device Testing | **Blocked** (Hardware) | No local iOS simulator or connected Android device; Expo Go / EAS manual steps will be provided. |

---

## Decisions Made

1. Created local branch `ship-ready` (`dbf57ea`) without modifying `main` (`ca1030f`) and without pushing.
2. Preserved `AGENTS.md` and `DESIGN.md` as authoritative wherever `ship-ready` suggests conflicting patterns (e.g., no web fonts, no raster/image-generated mascot art, no unvetted third-party skills).
3. Saved 37 baseline "before" screenshots outside git in the session artifact directory to keep repository history lightweight.

---

## How to Run and Test

```bash
npm install
npx expo start --web        # Web dev server (http://localhost:8081)
npx expo start              # Expo Go QR for iOS / Android
npm run admin               # Local owner admin & practice server (http://127.0.0.1:4000)
npx tsc --noEmit            # Type check
npx expo lint               # Lint
npm test                    # Unit tests (Jest)
npm run test:scripts        # Admin, sounds, email & PGlite SQL tests
npx expo export --platform web --clear  # Static web production build -> dist/
```
