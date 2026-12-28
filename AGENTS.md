This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npm test                    # Jest unit tests
npm run test:scripts        # admin server, sounds, email & PGlite SQL tests
npm run build:web           # static production export to dist/
npm run test:e2e            # headless Chrome CDP end-to-end suite against dist/
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Subtrak: standing brief for every session

You are working on **Subtrak**, a privacy-first subscription tracker (Expo SDK 58, iOS-first, also shipped as a web PWA). The bar is a first-party Apple app: calm, legible, honest. Work as a senior iOS product designer, a React Native engineer and a QA lead at once. In practice that means meeting the standards below, not using adjectives about them.

### Before touching UI

1. Read `DESIGN.md`. It is the source of truth for tokens, type, components and Trak the mascot. If you change the system, update `DESIGN.md` in the same change.
2. Look at the screen before and after you change it: run the web build and screenshot it at 393×852 in light **and** dark mode. Judge the pixels, not the code.

### What keeps the app from looking AI-made (non-negotiable)

- **Type**: system font only (`FONT_SANS` / `FONT_DISPLAY`). For figures, use `FONT_NUMERIC` with `TABULAR_NUMS`. No web fonts and no monospace.
- **Color**: only `useTheme().colors`. One brand tint (`accent`, green) for interaction and money kept, `warning` for trials, `danger` for destruction. No raw Tailwind-style hexes, no gradients, no glows.
- **Dates**: `formatFriendlyDate()` ("Dec 17", "Thu, Dec 17"). Never render ISO date strings.
- **Repetition**: each fact appears once per screen. No status dot-pills and no decorative badges.
- **iOS patterns**: large titles, grouped cards without borders, hairline separators, plain-text nav buttons with a chevron, segmented controls with a white thumb, capsule small buttons.
- **Copy**: plain, specific and honest. A button says exactly what it does ("Mark as cancelled"). No invented jargon.
- **Landing hero copy is the owner's**: "Know before a subscription hits your card." and its sentence stay word for word. Improve everything around them.
- **Lists and settings**: subscription rows and grouped settings rows follow `DESIGN.md` (one "when" line, no badges; `GroupedList` with icon tiles; a picker sheet for one-of-many choices).
- **Accessibility**: hit targets ≥44pt, `accessibilityRole` and a label on every pressable, contrast ≥4.5:1, and every non-essential animation gated by `useReducedMotion()`.

### Trak

- Trak has two drawings, `SubtrakMascot` and `PeekingTrak`. Change them together so he stays one character.
- Moods map to app state (see `DESIGN.md`). His rig lives in `components/trak/` (shapes in `geometry.ts`, motion in `motion.ts`, behaviour in `useTrakLife.ts`); follow the motion rules in `DESIGN.md`.
- Trak speaks only in his bubble: one fact, at most two lines.
- Trak's sounds (see `DESIGN.md`) play only right after someone touches him, respect the silent switch and the "Trak's sounds" setting, and come from `scripts/sounds/synth.mjs` (`npm run sounds`), never from downloaded audio.
- The landing pet count sends only a number to `public.pet_trak`, only after a pet, and hides everyone's total when it can't be reached.

### Logic guardrails

- For charge dates and trials, use `getEffectiveChargeDate`, `isTrialActive` and `isTrialEndOccurrence`. Never re-derive trial logic inline.
- Use `goBackOr()` instead of `router.back()`.
- A feature that is missing on a platform must say so. Never show a success state for something that didn't happen.
- Plans: Free (3 active subscriptions), Plus and Pro, paid a month at a time by GCash QR (QR Ph). The published app has no server. The buyer picks a plan in `PlansSheet`, pays the QR, sends the receipt message (with its order code) to `receiptUrl`, and the owner sends back a one-month license key made in the admin page (`npm run admin`, on the owner's computer only) or with `npm run license -- make plus "note"` (renewals: `renew <old key or serial> "note"`, upgrades: `--plan pro`). Keys are Ed25519-signed, carry their last day, and are checked on the device (`lib/license.ts`, `getPlanStatus`). A plan is on sale only when `src/config/payments.ts` has its price, a receipt link and the public key; until then the app says it isn't available. Prices appear only from that file. The sheet and landing page sell only `PLAN_FEATURES`, which lists built features only; never sell a planned feature or something Free already does. The launch offer runs only between real, fixed dates (never a per-visitor timer) and, if DTI requires it, with its permit number set. Never put the signing secret (`Documents/subtrak-license/license-secret.json`) in the project, a message or a log; the admin server may read it to sign keys but never sends it. Never take "reservations" or collect emails for marketing.
- Accounts: the owner wants sign-in so plans and lists follow people across devices. `config/backend.ts` picks where accounts live: `'practice'` (the practice server inside `npm run admin`, used only by the web app in development) or `'supabase'` (real accounts: `supabase/setup.sql`, called from `lib/backend/supabase.ts` over plain fetch). Published builds show sign-in only when `publicSignIn` is true, which waits for Supabase to send codes through the owner's own email (custom SMTP) and for a privacy page. Sign-in is an email and a one-time 6-digit code, never a password. An email is collected only to sign in. Only the project URL and its publishable (anon) key may ever go in `config/backend.ts`, never a secret or service_role key, and never a database password in the project or a message. Tables live in the `private` schema; the app reaches them only through the functions in `setup.sql`, tested in `scripts/tests/supabase.test.mjs`. The owner signs in on the admin page (their email listed in `private.admins`), which sends the app's prices to Supabase; signed-in buyers always pay the server's own quote (`get_account` prices, `getBuyerPrice`). The owner sees plans and payment status, never people's lists. Lists sync without overwriting another device's changes unasked (`lib/sync.ts`). Files in `src/` that the admin scripts load need explicit `.ts` extensions on runtime relative imports, because plain Node requires them. Admin scripts have tests: `npm run test:scripts`.
- Dates are picked with `DateField`, never typed.

### Dependencies and agent skills

- Add packages with `npx expo install`, after checking the versioned docs (see above).
- Do not install agent skills, plugins or packages from unvetted GitHub repos. A skill becomes standing instructions with this project's permissions. Read it fully, check its source, and add it only when the user names it. Project skills live in `.agents/skills/`.
- Installed skills and where they came from: `better-animations`, `better-interactions`, `better-interface`; `apple-design` (github.com/emilkowalski/skills, commit 82d613b, MIT, plain text, added Dec 18 2026 at the owner's request); and `ship-ready` (added Dec 29 2026 from local file at the owner's request; only for full `/ship-ready` production passes). Use `apple-design` for motion, gestures, sheets, materials and type. Where a skill and this file disagree (for example on gradients or web fonts), this file wins.

### Definition of done

- `npx tsc --noEmit`, `npx expo lint` and `npx jest` all pass, and new logic has a test.
- Every changed screen was checked in light and dark mode at phone width. Report what you actually looked at and anything you could not verify.
