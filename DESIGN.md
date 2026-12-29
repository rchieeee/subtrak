---
version: 4.6
name: Subtrak
description: Apple-native design system. System font, iOS semantic colors, grouped inset lists, one green brand tint, honest copy, and Trak the cat.
colors:
  light:
    background: "#F2F2F7"        # systemGroupedBackground
    surface: "#FFFFFF"           # secondarySystemGroupedBackground
    surface-subtle: "#F2F2F7"
    surface-strong: "#E5E5EA"
    separator: "#C6C6C8"         # hairline on native, #E5E5EA at 1px on web
    label: "#000000"
    label-secondary: "#6C6C70"   # darker than iOS secondaryLabel so 13pt text passes AA
    label-muted: "#737378"
    tint: "#248A3D"              # accessible systemGreen; interaction + money kept
    on-tint: "#FFFFFF"
    warning: "#B35000"           # trials, upcoming charges
    danger: "#D70015"            # destructive only
  dark:
    background: "#000000"
    surface: "#1C1C1E"
    surface-elevated: "#2C2C2E"
    separator: "#38383A"
    label: "#FFFFFF"
    label-secondary: "#AEAEB2"
    tint: "#30D158"
    on-tint: "#04210E"
    warning: "#FF9F0A"
    danger: "#FF453A"
  category:                      # Apple system colors, one per category
    entertainment: "#FF3B30"
    music: "#FF2D55"
    ai_productivity: "#5856D6"
    cloud_tech: "#007AFF"
    gaming: "#AF52DE"
    fitness_health: "#FF9500"
    news_learning: "#A2845E"
    utilities: "#30B0C7"
    other: "#8E8E93"
typography:
  family: system (SF Pro on Apple platforms; -apple-system stack on web)
  figures: same family with tabular-nums (FONT_NUMERIC + TABULAR_NUMS)
  large-title: { size: 34, weight: 700, line: 41 }
  section-title: { size: 20, weight: 700, line: 25 }
  headline: { size: 17, weight: 600 }
  row-title: { size: 17, weight: 600, line: 22 }   # lists of subscriptions
  row-subtitle: { size: 15, weight: 400, line: 20 }
  settings-row: { size: 17, weight: 400, line: 22 }  # grouped list rows
  body: { size: 15, weight: 400, line: 20 }
  footnote: { size: 13, weight: 400, line: 18 }
radius:
  card: 14
  control: 10
  button-md: 12
  button-lg: 14
  button-sm: capsule
  modal: 22
motion:
  press: 110ms
  enter: 200ms
  move: 220ms
  spring-snappy: { tension: 340, friction: 28 }
---

# Subtrak design system (v4)

The bar is a first-party Apple app: calm, legible, honest. If a choice would look
at home in Settings, Wallet or Health, it is probably right. If it would look at
home on a SaaS landing page template, it is probably wrong.

Tokens live in `src/theme/theme.tsx`. Read colors only through `useTheme().colors`.

## Principles

1. **Say each fact once per screen.** The Overview used to show the same trial four
   times. Pick the one place a fact belongs and remove the echoes.
2. **Plain, specific, honest copy.** Buttons say what they actually do. Subtrak
   cannot cancel a subscription with the provider, so the action is
   "Mark as cancelled", never "Snip & save". No coined jargon ("bill radar",
   "ledger studio") in UI text.
3. **Dates the way people say them.** Use `formatFriendlyDate()`: "Dec 17",
   "Thu, Dec 17", "Jan 2, 2027". Raw `YYYY-MM-DD` never reaches the screen.
4. **One accent.** Green (`accent`) marks what you can tap and money you kept.
   Orange (`warning`) means a trial or charge is close. Red (`danger`) only
   destroys. Everything else is gray.
5. **Hierarchy through type and space, not decoration.** No status dot-pills, no
   gradients, no glows, no glossy inset shadows, no borders around cards.

## Layout and components

- **Screens**: tab roots use a large title (34/700, `TYPE_RULES.h1`) at the top
  of the scroll content, with an optional sentence-case date above it
  ("Tuesday, December 15") and one circular tinted `+` (`AddCircleButton`).
  The title scrolls with the content; nothing above the list is pinned. Pushed screens use a 52pt nav bar: `‹ Back` in tint on the left
  (`chevron-back`, 17 regular), centered 17/600 title, plain tint action on the
  right.
- **Sections**: 20/700 section title in `label` color above a card, with an
  optional tint link on the right ("Calendar"). 24pt between sections.
- **Cards**: white (`surface`) on `background`, radius 14, no border, no shadow
  on native. Rows are ≥60pt tall with 16pt horizontal padding, separated by
  hairline dividers inset past the leading icon.
- **Subscription rows** (Overview "Coming up", Subscriptions, Calendar): 40pt
  service icon; 17/600 name; one 15pt line under it saying when ("In 6 days",
  "Trial ends in 2 days" in `warning`, "Cancelled Dec 1"); price 17/600 on the
  right with the cycle ("Monthly") under it. No "Trial" badges, no payment
  method, no middle-dot strings.
- **Grouped settings lists** (`components/ui/GroupedList`): `ListSection` gives
  the 13pt header and footer outside the card; `ListRow` is 17pt regular with an
  optional 30pt icon tile (radius 7, glyph in `surface` color so it reads on
  every tint in both appearances), a gray value, and a chevron when it opens
  something. Tiles are `accent` by default, `textSecondary` for utilities and
  `danger` for destructive rows. Use `plain` for rows without tiles. Explain a
  setting in the section footer, not under the row.
- **Choosing one value from many** (currency): a row with the current value and a
  chevron that opens a checklist sheet (`CurrencyPickerSheet`). Never a wall of
  chips.
- **Search**: iOS search field, 40pt, filled with `surfaceStrong` (dark:
  `surface`), placeholder "Search". Sort is plain tint text beside it.
- **Buttons** (`components/ui/Button.tsx`): `primary`/`accent` are tint-filled,
  `secondary` uses the iOS gray fill (`rgba(118,118,128,0.12)`), `ghost` is
  plain tint text, `destructive-outline` is red text on gray fill. Small buttons
  are capsules; large ones are 50pt with 17pt semibold labels.
- **Segmented controls**: white thumb on a translucent gray track (dark mode: gray
  thumb). Never a black selected state.
- **Filter chips**: capsules in a horizontal scroll; selected chips are
  tint-filled with `onAccent` text. Only offer filters that match something
  (Subscriptions shows the categories the person actually has).
- **Tab bar**: floating frosted capsule, tint for the active tab. Never stack a
  second floating frosted bar above it (onboarding places its primary commit
  button inline inside the setup card). On the web, `FrostedSurface` emits
  `data-frosted` and falls back to opaque system surfaces under `@supports not
  (backdrop-filter)`, `prefers-reduced-transparency: reduce`, and
  `prefers-contrast: more`.
- **Calendar**: the month sits in a card with "December **2026**" and plain tint
  chevrons (no boxed buttons). Today's number is tint and bold; the selected day
  is a filled tint circle. A charge day shows the service's icon under the
  number, ringed in `warning` on a trial's last day. No legend, no weekly chart.
  Below the card one list shows the whole month, or only the tapped day with
  "Show all of December". Calendar reminders (.ics) download on web and open the
  native share sheet on phones and tablets via `lib/fileTransfer.ts`.
- **Text fields**: at least 44pt tall with 16px text. Smaller text makes iOS Safari
  zoom the whole page when the field is focused.
- **Dates**: never ask people to type a date. Use `components/ui/DateField`: the
  iOS compact date button (`@expo/ui` DateTimePicker), the Material date dialog
  on Android, and the browser's own `<input type="date">` on web
  (`DateField.web.tsx`). Quick chips ("Today", "+7 days") sit underneath.
- **Switches**: tint track, white thumb (`SWITCH_THUMB`). On web, pass
  `activeThumbColor` too, or react-native-web draws the thumb teal.
- **Sheets** (`components/ui/AnimatedModalShell`): pickers, Plans and the install
  guide are `presentation="sheet"` (the default). Under 640px wide a sheet rises
  from the bottom with a grabber and leaves the same way; wider, it sits in the
  middle. Alerts and confirmations ("cancelled") are `presentation="dialog"`.
  Motion follows `.agents/skills/apple-design`: a critically damped spring to
  open; dragged by the grabber it follows the finger 1:1, can be caught
  mid-flight, resists past fully open (rubber band), and on release goes to the
  resting place nearest where the throw was heading, keeping the finger's speed
  (`lib/sheetPhysics.ts`). Escape, the dimmed page and Close also close it.
  Under Reduce Motion it cross-fades. The modal shows whenever `visible` is
  true; `mounted` only keeps it on screen while it leaves. Inset lists inside a
  dark sheet use `surfaceStrong`, because the sheet itself is `surfaceElevated`.

## Landing page

`src/app/index.tsx` reads like an Apple product page, not a SaaS template. The
hero copy is the owner's and does not change: "Know before a subscription hits
your card." / "Subtrak keeps a list of what you pay for, shows what charges
next, and flags free trials before they turn into bills."

1. Hero, alone on the first screen: Trak (entrance once, follows the pointer),
   his pet line, the headline, the sentence, "Install Subtrak" and "Try
   interactive demo" in regular browser tabs (or "Open Subtrak" once installed
   as a native app / standalone PWA), then the free footnote.
   - **Pet line** (`components/landing/HeroTrak`, `PetLine`): "Tap Trak to pet
     him." until the first pet, then "12 pets from you · 18,204 from everyone"
     (13pt, numbers 600 and tabular, rolling digits that rest under Reduce
     Motion), with the speaker switch for his sounds beside it. A tap or a hold
     is one pet; 10, 50, 100, 500, 1,000… earn a cheer (two hops and his trill).
   - Your count stays in the browser. Everyone's is one number in Supabase
     (`public.pet_trak`): nothing is sent until someone pets him on this visit,
     then only a number in small batches (`lib/petSender.ts`). If it can't be
     reached, only "from you" shows; never a made-up total.
2. "What do you pay each month?": the app's own Trak and spending dial
   (`PeekingTrak` + `CycleArcCard`), driven by service chips and a currency
   control. Trak's line adds the one figure the dial doesn't show (per day).
   "Track these N in Subtrak" brings the picks into the app.
3. "What Subtrak does": one row per feature, each beside a small piece of the
   real UI built from real components (`components/landing/LandingVisuals`),
   alternating sides on wide screens. Sample dates come from the visitor's
   clock, never the build's. Every line must be true of the app today.
4. "Private by design".
5. "Free, Plus and Pro" (`components/landing/PlansSection`), only once the plans
   are on sale: three cards (name, price, one hairline, built features with
   icons), no buttons and no "most popular" badge. The launch offer line sits under
   the intro while it runs, with its real end date and DTI permit number.
6. A closing line ("Free for up to 3 subscriptions." until the plans are on sale,
   then "Start with the free plan.") and the one "Open Subtrak" action. Wide
   screens add a QR code to open Subtrak on a phone.

Nothing fades in on scroll; the hero's entrance is the page's one moment.

No fake phone frames, sticky install bars, all-caps eyebrows, invented savings
percentages, waitlists or "early-bird" pricing.

## Mascot: Trak

Trak is a small black cat who watches your bills. He has one personality and two
drawings, which must stay consistent:

| Component | Where | Notes |
|---|---|---|
| `SubtrakMascot` | empty states, 404, cancel success, calendar day card | full body, 6 moods |
| `PeekingTrak` | Overview hero card | head and paws gripping the card edge, with a speech bubble |

**Moods mean app state, not decoration.**

| Mood | When |
|---|---|
| `calm` | everything is fine |
| `curious` | the person is exploring or setting up |
| `alert` | a trial ends or a charge lands within 7 days (collar turns orange) |
| `celebrate` | a plan was cancelled, money kept, or Trak was tapped or petted |
| `chill` | nothing tracked yet |
| `confused` | not found or error |

**Anatomy**: neutral black fur (`#1C1C1E`, dark `#2C2C2E` with a `#636366` rim),
white eyes with a highlight, coral nose `#FF8C73`, gray whiskers, and a green collar
band with a charm (orange when alert). Colors come from `components/trak/palette.ts`.

**Rig** (`components/trak/`): one drawing, many moving parts.

| File | What it holds |
|---|---|
| `geometry.ts` | Every shape and pivot: both faces (seated 96×96, peeking 180×78), ears that rotate on their own pivots, the two-piece tail, the mood poses (face, head tilt, ear angles, breathing and tail tempo). Pure, tested. |
| `motion.ts` | The motion vocabulary: springs by job (`pursuit`, `head`, `ear`, `land`, `settle`, `peek`, `enter`), curves (`EASE_OUT`, and `GRAVITY` only for falling), CSS loops (`BREATHE`, `swing`, `POP`, `floatUp`, `bob`). |
| `useTrakLife.ts` | His mind: blinks, glances, ear twitches, head that follows his eyes, pointer gaze on the web. |
| `TrakHead.tsx` | The head both drawings share, so he is one character. |

**Life** (all of it on the UI thread or the compositor, never in React state):

- **Eyes**: blink every 2.6–5.8s (70ms close, 130ms open), sometimes twice. Glances
  are saccades (a fast jump, often with a blink); following the pointer is smooth
  pursuit. The highlight moves less than the pupil, so the eye reads as round.
- **Head**: tilts toward where he looks (up to 4°) on a slow spring; each mood has
  a resting tilt (curious leans, confused tilts the other way).
- **Ears**: rotate on their own pivots with a bouncy spring; a random flick every
  5–11s; flat and sideways asleep.
- **Breathing**: from the floor up, tempo by mood (asleep 2.3s, alert 1.25s).
- **Tail**: two pieces, the tip a beat behind the base, so it waves; tempo by mood
  (celebrate wags fast, alert barely moves).
- **Marks**: `!` pops in when alert, `+` sparks when celebrating, `?` bobs when
  confused, `z` drifts up while asleep.

**Touch** (`interactive`):

- **Press in**: he crouches at once (anticipation) and looks at your finger.
- **Tap**: a hop with stretch on take-off and squash on landing, a happy face for
  about a second, and one light haptic on landing.
- **Hold** (420ms): petting. Happy face and a fine purr until you let go.
- **Asleep** (`chill`): a tap wakes him with a stretch; he dozes off again after 7s.
- `PeekingTrak` rises from behind the card on arrival, grips the edge, ducks a
  little as you scroll, and his bubble pops when its message changes.

**Sound** (`lib/trakSound.ts` on the web, `trakSound.native.ts` on phones):

| Event | Sound |
|---|---|
| Tap | a short "mrrp" chirp at take-off. Quick taps climb in pitch (up to +15%), and every chirp wobbles ±3% so a run never sounds machine-made. |
| Hold | a purr that fades in and fades out when you let go |
| Waking him | a small yawn |
| Cancel success, pet milestones | a happy trill with his collar bell |

- He only makes a sound right after someone touches him (or taps "Mark as
  cancelled"). Never on load, never on a timer.
- Quiet (60% volume, levels matched), mixed with music, silent when the iPhone
  is on silent. "Trak's sounds" in Settings and the speaker on the landing page
  turn them off; on by default.
- A sound that would start late is skipped rather than played out of sync.
- The sounds are synthesized from numbers in `scripts/sounds/synth.mjs` (no
  recordings). Change them there, run `npm run sounds`, and pick the voice
  (soft, squeaky or low) on the admin page; `npm run test:scripts` checks the
  files match the code, stay under −3 dBFS and never click.

**Rules for changing him**

- Animate only transforms and opacity. Loops are CSS animations (compositor on the
  web, UI thread on iOS and Android); reactions are shared values with springs.
- No ease-in on anything you start; gravity easing only for falling.
- One haptic per event, on the moment that matters (landing, not take-off).
- Reduce Motion turns every loop and reaction off; he still changes face. Traks
  under 30px stay still. Ambient timers and loops also pause automatically when
  the browser tab is hidden (`visibilitychange`) or the mobile app is
  backgrounded (`AppState`).
- Check both themes and keep 60fps: the landing page and Overview hold 0 frames
  over 25ms after load in Chrome.

**Voice**: Trak talks only in the speech bubble. The bubble holds a short bold
title (13/600, colored by tone) and one sentence of at most two lines. One fact,
plain words: "ChatGPT Plus trial ends in 2 days, then bills $20.00."

## Accessibility

- Text contrast is at least 4.5:1 for body text and 3:1 for large text, in both themes.
- Hit targets are at least 44×44pt. Every pressable has `accessibilityRole` and a label;
  section titles use `accessibilityRole="header"`.
- Decorative SVGs are hidden from assistive tech. Trak's button is labeled
  "Trak, the Subtrak cat" (asleep: "Trak, asleep"), with a hint that says what a tap does.
- `useReducedMotion()` gates every non-essential animation.

## Logic the UI depends on

- Trials: use `getEffectiveChargeDate`, `isTrialActive` and `isTrialEndOccurrence`
  from `lib/money.ts`. An expired trial is a paid plan that renews from its trial
  end date.
- Navigation: use `goBackOr()` from `lib/navigation.ts`, never bare
  `router.back()`, so deep-linked screens can still go back.
- Features that differ by platform must say so honestly and never fake success.
  Exported `.json` backups, `.csv` spreadsheets, and `.ics` calendar reminders
  download directly on web and open the OS share sheet with real files on iOS,
  iPadOS, and Android (`lib/fileTransfer.ts`). Backups can be restored via
  `ImportBackupSheet` (`lib/backup.ts`) with preview and Undo. The `/privacy`
  page explains what stays on device and what optional accounts store, linked
  from Landing, Settings, and Account.
- Calendar data comes from `getMonthCharges()` in `lib/calendarInsights.ts`.
- Plans: Free (3 active subscriptions, no account), Plus and Pro, paid a month at
  a time by GCash QR. Prices and the launch offer live in `config/payments.ts`
  (public values only); `lib/payments.ts` decides what is on sale and words the
  price the App Store way: "₱29 for the first month, then ₱49 a month".
  `PLAN_FEATURES` in `lib/entitlements.ts` lists only built features, and the
  sheet and landing page sell exactly that list.
- `PlansSheet` is the one place plans are sold:
  - plans: Plus and Pro as radio rows in one inset group (name, price line,
    one-line summary, a filled check for the pick), the launch offer line when it
    runs, then "Continue with <plan>" and "I have a license key". Someone on a
    plan sees its last day and "Pay for another month of <plan>" or "Switch to".
    Not on sale: the rows without prices and a Done button. Signed in, each
    row shows the server's own quote (`getBuyerPrice`, from `get_account`),
    because the payment is checked against it; a plan the server isn't selling
    reads "Not on sale right now" and "Continue" is disabled, so nobody pays for
    it. The sheet asks the server again when it opens and on the pay step.
  - pay: numbered steps. 1. "Pay ₱N with QR Ph" and the QR on a white card
    (the one fixed white in the app: QR codes need a light ground to scan in dark
    mode). Then one of three, depending on the buyer:
    - signed in (accounts on): 2. "Enter the reference number", one field and
      "Send for checking". After sending, the sheet shows "Payment sent" and one
      inset card with the amount, plan and reference; the plan turns on by
      itself when the owner approves it, with a "Subtrak <plan> is on" toast.
      If the sheet is still open, it follows that payment: "Subtrak <plan> is
      on" with its last day, or "Payment not approved" with the reason. It
      never shows the QR again for a payment already sent.
    - signed out, receipt link set: 2. "Send your receipt" with a ready-made
      message in an inset box (amount, plan, order code like PLUS-29-K7Q2 from
      `lib/orderCode.ts`, and "Current key: <serial>" when renewing), "Copy
      message" (Share on phones) and "Open <channel>"; 3. "Enter license key".
    - signed out, no receipt link (accounts on): 2. "Sign in to send your
      payment".
    The subtitle says what the money buys; the price shows once, in step 1.
    The sheet resets when it opens, never while it slides away.
  - key: `LicenseKeyForm`, one multi-line field, "Use this key", a plain error
    under the field (cut off, not valid, turned off, or ended on <date>).
  Settings shows "Free plan N of 3" and "Enter license key" while free, with a
  footer when a plan has ended; on a plan, "Subtrak <plan>" with "N days left"
  and a footer naming the key's last day. Locked rows ("Export spreadsheet",
  "Add a year of renewals to Calendar") show the plan they need as their value
  and open the sheet with that plan picked. `getPlanStatus()` re-checks the
  stored key every time (signature, revocation, last day), so an ended month
  falls back to Free and keeps every subscription. Never ask for an email except
  to sign in, and never say a spot is "reserved". When the free limit blocks an add, show
  `LIMIT_REACHED_MESSAGE`, which says how to free a slot.
- The launch offer is real or absent: fixed dates the same for everyone, a
  day-level countdown ("Ends Tue, Dec 29"), never a timer that resets per visitor,
  first purchase only. Show "Per DTI Fair Trade Permit No. …" with it when set.
- Away mode (Pro, `app/away.tsx`, opened from the Calendar title row): two date
  rows in an inset group, one total card ("Renews while you’re away"), then the
  charges as Calendar-style rows that open the plan and its cancel steps. Trials
  that turn paid are in `warning`. On Free the Calendar button opens the plans
  sheet with Pro picked.
- Accounts (`app/account.tsx`, `lib/backend`, `lib/accountSync.ts`): sign-in
  is an email and a 6-digit code, never a password. Settings shows an "Account"
  group above "Plan" while accounts are on (`ACCOUNTS_ON`), backed by Supabase
  in published builds once `publicSignIn` is enabled (or the local practice
  server in development when `mode: 'practice'`). The Account screen: signed out, a title, one sentence, the
  email field and "Send code", then the code field, "Sign in", "Send a new code"
  and "Use a different email"; signed in, an "Account" group (Email, Plan,
  Subscription list with its save state), "Payments" (amount, plan, sent time and
  reference, status as the value), then "Save now", "Sign out" and a red "Delete
  account", each behind a plain dialog that says what stays and what goes.
  The practice server says so in one small note; never imply it is the real
  service. When two devices changed the list, the screen says how many
  subscriptions each side has and offers "Keep this device’s list" or "Use the
  account’s list"; nothing is overwritten unasked (`decideSync` in `lib/sync.ts`).
  The plan from approved payments and the plan from a key both count; the better
  one wins (`getPlanStatus`).
- The owner's admin tools come in two places, both in the same tokens and system font:
  - **On your phone (`app/admin.tsx`, `/app/admin`):** signs in with the owner's email and a 6-digit code, calls only Supabase's `private.is_admin()` RPCs (`admin_overview`, `admin_decide_payment`, `admin_set_prices`) so non-owners get `403`, and lets the owner check pending GCash references (with one-tap copy and customizable rejection reasons), browse buyers and checked history, and sync live Supabase prices. Signed-in verified owners also see an "Owner dashboard" row in `app/account.tsx`.
  - **On your computer (`npm run admin`, `scripts/admin`):** a tabbed local HTML page (`127.0.0.1` only, strict CSP) with a 4-tile KPI summary, Payments (copyable GCash reference & rejection reason dialog), Make a key, Keys, Prices & offer, Accounts, and Trak’s sounds. Offline Ed25519 license keys (`license-secret.json`) and Trak’s voice stay exclusively on the owner's computer. Both views show each account's plan and when its list was saved, never what is in the list.
- **Install-first Browser Demo & Multi-Platform Install Sheet** (`lib/appMode.ts`,
  `components/InstallGuideModal.tsx`, `config/downloads.ts`):
  - Visiting `getsubtrak.vercel.app` in a regular browser tab runs **Interactive
    Demo Mode** (excluding `/app/admin` and `/privacy`, which always work
    directly). Visitors get a pre-loaded sample ledger with a calm non-floating
    preview banner so they can explore Overview, Trak, Subscriptions, Calendar,
    and Detail; attempting to save a subscription opens the **Install Subtrak**
    sheet with a contextual message naming the service and reminder lead time.
  - The Install Sheet uses a gliding `SegmentedControl` (`Android` | `iPhone` |
    `Desktop`), auto-selecting the visitor’s device: Android shows the signed
    `.apk` download (when `DOWNLOAD_CONFIG.androidApkUrl` is set) or Chrome
    install + GitHub Releases link; iPhone shows Safari *Share → Add to Home
    Screen* + Apple Calendar `.ics` billing-link alerts (or App Store / TestFlight
    if configured); Desktop shows 1-click browser install + phone QR code.
- **Renewal & free-trial alerts with direct billing-page links**
  (`lib/notificationPlan.ts`, `lib/notifications.native.ts`, `lib/webPush.ts`,
  `public/sw.js`, `lib/calendarAlert.ts`):
  - Every scheduled notification (native `expo-notifications` on Android APK /
    iOS, Web Push on installed PWAs once VAPID is configured, and `.ics`
    Calendar `URL:` entries) carries the service’s validated `https://` billing /
    cancellation page link so users can tap **Open billing page** straight from
    the alert to cancel before they are charged.
- Currency conversion uses fixed rates from `data/currencies.ts`. Any screen that
  converts must not imply live rates.
