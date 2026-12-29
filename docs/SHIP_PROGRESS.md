# Subtrak — Ship-Ready Progress

**Branch:** `ship-ready` (branched cleanly off `main` `ca1030f`, never modifying `main` or pushing)  
**Current Phase:** Phase 9 complete — **Ship-Ready Pass Done**  
**Next Step:** Owner review of `docs/FINAL_REPORT.md`, completion of owner-only Supabase dashboard steps (if enabling public accounts), and approval to merge `ship-ready` → `main` / deploy.

---

## Project Brief

- **Product:** **Subtrak**, a privacy-first subscription tracker that helps people see what they pay for, what charges next, and which free trials are about to bill.
- **Core user flow:** Add subscriptions (from 62 built-in templates with real official icons or custom entries), view monthly/yearly spend and upcoming renewals/trials, track "worth it" usage check-ins, add `.ics` calendar reminders, mark subscriptions cancelled to track money kept, and export/import `.json` backups.
- **User roles:**
  - `R-01` **Free / Local User** — tracks up to 3 active subscriptions locally on device (no account required).
  - `R-02` **Plus / Pro Subscriber** — unlocks unlimited active subscriptions, `.csv` export (Plus), Away mode, and 1-year `.ics` calendar export (Pro) via Ed25519 license key or optional signed-in Supabase account + GCash QR Ph payment.
  - `R-03` **Owner / Admin** — manages payments, Ed25519 license keys, prices/launch offers, and Trak's voice from the local-only admin web UI (`npm run admin`).
- **Tech stack:** Expo SDK 58 (`expo` ~58.1.5), React Native 0.88.2, React 19.3, TypeScript 6, Expo Router (static web + native iOS/Android), Zustand 5, Reanimated 4 + Worklets, `react-native-svg`, `expo-blur`, `expo-audio`, `expo-file-system`, `expo-document-picker`, `expo-sharing`, TweetNaCl Ed25519, optional Supabase Postgres + Auth OTP (`supabase/setup.sql`), static web deployment on Vercel (`vercel.json`).
- **Supported devices:** iPhone, iPad, Android phones/tablets (Expo Go & EAS builds), and Desktop/Mobile Web PWA (`320px`–`1920px+`, light & dark mode).
- **Mascot:** **Trak** (minimalist black cat with green/orange collar charm) in two synchronized vector components: `SubtrakMascot` and `PeekingTrak`, rigged in `src/components/trak/` with synthesized Web/Native sounds (`scripts/sounds/synth.mjs`).

---

## Verification Milestones

| Phase | Milestone | Status | Evidence |
| --- | --- | --- | --- |
| Phase 0 | Baseline branch `ship-ready` (`dbf57ea`), secret scan, 37 before screenshots (`360px`–`1920px`) | Verified | `0` secrets leaked; 37 before PNGs captured |
| Phase 1 | Full inventory, audit & implementation plan approved by owner | Verified | Approved (`A1`–`A4`) |
| Phase 2 | Vetted UI skills (`apple-design`, `better-interface`, `better-animations`, `better-interactions`) & Apple HIG Liquid Glass alignment | Verified | Zero contradictions with `AGENTS.md` / `DESIGN.md` |
| Phase 3 | SDK 58 alignment (`expo-doctor`), security headers (`vercel.json`), `/privacy` SW precache (`public/sw.js`) | Verified | `npx expo-doctor` **20/20** (`c399e45`) |
| Phase 4 | Onboarding glass-on-glass & 360px currency fix, Liquid Glass solid fallbacks, dark focus contrast, Add/404/Account/Desktop tab polish | Verified | Before/after screenshots + E2E (`f9e0966`, Round 1 fixes) |
| Phase 5 | Trak foreground-only lifecycle pause (`visibilitychange` / `AppState`) + unit tests | Verified | `lifecycle.test.ts` + 21/21 Jest suites (`08f7c50`) |
| Phase 6 | Committed `npm run test:e2e` suite (adversarial forms, double-submit, backup restore, 1,000-record stress, offline/reconnect, reduced transparency, CWV) | Verified | Passed twice in a row; LCP 68–76ms (landing), CLS 0 (`44417b0`) |
| Phase 7 | Root `README.md`, `.env.example`, `docs/USER_GUIDE.md`, release/rollback guide, clean-clone test | Verified | Clean clone passed `INSTALL`, `TSC`, `LINT`, `JEST`, `SCRIPTS`, `DOCTOR`, `BUILD`, `E2E` (`e37e342`) |
| Phase 8 | Independent read-only review subagent (Round 1 caught 9 items; all 9 fixed + regression tests added; Round 2 signed off with 0 blocking issues) | Verified | Round 2 PASS on `08e1a27` |
| Phase 9 | `docs/FINAL_REPORT.md` handover, before/after comparison, test table, manual steps, and 5-minute demo script | Verified | `docs/FINAL_REPORT.md` written & committed |

---

## Complete System Inventory & Status

### Screens & Modals

| ID | Screen / Modal | Status | Evidence / Notes |
| --- | --- | --- | --- |
| `S-01` | Landing (`/`) | Verified | Owner hero copy intact, `aria-checked`, PHP conversion & 3-plan cap, Privacy link, LCP `68–76ms`, CLS `0`. Live Supabase `pet_trak` returns `200` (`hzqkfojridutynwggwhz`). |
| `S-02` | Privacy (`/privacy`) | Verified | Responsive `320px`–`1280px` light/dark, linked from Landing, Settings, Account, precached in `sw.js` (`subtrak-v2`). |
| `S-03` | First-Run Onboarding (`/app`, empty) | Verified | Glass-on-glass floating dock removed; all 7 currencies fit unclipped at `360px`; saves in selected `homeCurrency`; 3-plan cap + Undo verified. |
| `S-04` | Overview (`/app`, populated) | Verified | PeekingTrak + CycleArcCard + Coming up + By category (accessible rows) verified `393px`–`1920px` light/dark; borderless desktop active tab pill. |
| `S-05` | Subscriptions (`/app/subscriptions`) | Verified | Search, status segmented control, sort cycle, dynamic category pills, 1,000-record stress verified. |
| `S-06` | Calendar (`/app/calendar`) | Verified | Official icons, trial rings, day filter, `.ics` reminders on web + native share, 2-column iPad/Desktop verified. |
| `S-07` | Settings (`/app/settings`) | Verified | Savings summary, plan/license key, currency picker, theme, Trak sounds, payment methods, export/import backup, CSV/ICS, Privacy, delete-all + Undo verified. |
| `S-08` | Add / Edit Subscription (`/app/add`) | Verified | Centered header, borderless capsule chips, 16px search/repeat inputs, template rows labeled, custom resets stale template, double-submit guarded without Free-limit deadlock, deep-link edit verified. |
| `S-09` | Subscription Detail (`/app/detail`) | Verified | Summary card, `.ics` reminder card, Worth-It check-in (currency-aware & undefined-safe), Cancel assist, Price history, Mark as cancelled + Undo verified. |
| `S-10` | Away Mode (`/app/away`) | Verified | Pro gate + `DateField` range + upcoming charge list verified in tests & screenshots. |
| `S-11` | Account (`/app/account`) | Verified | Platform-accurate backup fallback copy, 6-digit Supabase OTP sign-in enabled (`publicSignIn: true`), and conditional **Owner dashboard** shortcut for verified Supabase owners. |
| `S-11b` | Mobile Owner Dashboard (`/app/admin`) | Verified | Phone-first Owner Dashboard (`https://getsubtrak.vercel.app/app/admin`) backed strictly by Postgres `private.is_admin()` RPCs (`admin_overview`, `admin_decide_payment`, `admin_set_prices`): KPI summary, pending GCash payments with copyable ref & reject reason sheet, buyers/history search & filters, and live Supabase price sync. |
| `S-12` | Not Found (`/+not-found`) | Verified | `Open Subtrak` CTA, 15pt body copy, tabular `404`, Confused Trak verified light/dark. |
| `M-01` | `PlansSheet` | Verified | Radio selection, server quote hook, QR Ph step, order code, license key input. |
| `M-02` | `ImportBackupSheet` | Verified | Strict numeric validation, local date formatting, file picker + paste fallback, preview, restore + Undo verified E2E & unit tests. |
| `M-03`–`M-06` | `CurrencyPickerSheet`, `CancelSuccessModal`, `InstallGuideModal`, `AlertDialog`, `ToastStack` | Verified | Tested across light/dark and E2E Undo flows. |

### Core Features, Database & Integrations

| ID | Resource | Status | Evidence / Notes |
| --- | --- | --- | --- |
| `F-01`–`F-04` | Persistence, math, Free cap + Ed25519 license, JSON backup export/import | Verified | 21 Jest suites + `npm run test:e2e`. Native iOS/Android file picker/share requires physical device test. |
| `F-05` | CSV & `.ics` exports (Web + Native Share) | Verified (Web/Logic) / **Blocked** (Physical device) | Web downloads + pure generator tests pass; physical iOS/Android share sheets require device test. |
| `F-06` | Apple Liquid Glass & Accessibility (`FrostedSurface`, `+html.tsx`, `theme.tsx`) | Verified | Live `matchMedia` + `@supports` solid fallbacks verified (`rgb(28, 28, 30)`, `backdropFilter: 'none'`); dark `:focus-visible` verified (`rgb(48, 209, 88)`). |
| `F-07` | Trak Mascot Lifecycle & Sounds | Verified | Pauses on hidden tab/background (`lifecycle.test.ts`), unchanged bubble won't re-pop on tab return; `sounds.test.mjs` passes. |
| `F-08` | PWA Service Worker & Security Headers | Verified | `sw.js` (`subtrak-v2`) precaches `/privacy` and always returns valid `Response` on miss; `vercel.json` sets security headers. |
| `F-09`–`F-10` | Docs (`README.md`, `USER_GUIDE.md`, `.env.example`) & E2E Suite | Verified | Clean-clone test passed all commands from scratch. |
| `F-11`, `E-11`–`E-21` | Local PC Admin & Practice Server (`npm run admin`) | Verified | Upgraded Apple HIG tabbed UI (KPI strip, copyable GCash ref, reject reason dialog, buyer/history/key filters, phone companion link); 14 script suites / 57 tests pass (`npm run test:scripts`). |
| `DB-01`–`DB-06`, `E-01`–`E-10`, `I-01`–`I-02` | Live Supabase (`hzqkfojridutynwggwhz`) & GCash payments | Verified (PGlite + Live RPC probe) | Live `subtrak_health` `200`, `pet_trak(0)` `200`, unauthenticated `admin_overview`/`get_account` `401`, `publicSignIn: true` enabled. Owner completes 1-tap price sync at `/app/admin` or `npm run admin` after deploy. |
| `I-03` | Expo SDK 58 Packages | Verified | `npx expo-doctor` **20/20 passed**. |
| `I-04`, `I-05` | WebKit/Firefox & Physical iOS/Android | **Blocked** (Environment/Hardware) | Manual verification steps documented in `docs/FINAL_REPORT.md`. |

---

## How to Run and Test

```bash
npm install
npm run typecheck           # tsc --noEmit
npm run lint                # expo lint
npm test                    # Jest unit tests (21 suites)
npm run test:scripts        # Admin, sounds, email & PGlite SQL tests (14 suites)
npx expo-doctor             # Expo SDK 58 health check (20/20)
npm run build:web           # Export static production web build to dist/
npm run test:e2e            # Chrome CDP E2E verification against dist/
```
