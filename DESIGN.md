---
version: 4.1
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
  row-title: { size: 16, weight: 600, line: 21 }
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

- **Screens**: tab roots use a large title (34/700) at the top of the scroll
  content, with an optional uppercase date eyebrow and one circular tinted `+`
  action. Pushed screens use a 52pt nav bar: `‹ Back` in tint on the left
  (`chevron-back`, 17 regular), centered 17/600 title, plain tint action on the
  right.
- **Sections**: 20/700 section title in `label` color above a card, with an
  optional tint link on the right ("Calendar"). 24pt between sections.
- **Cards**: white (`surface`) on `background`, radius 14, no border, no shadow
  on native. Rows are ≥60pt tall with 16pt horizontal padding, separated by
  hairline dividers inset past the leading icon.
- **Buttons** (`components/ui/Button.tsx`): `primary`/`accent` are tint-filled,
  `secondary` uses the iOS gray fill (`rgba(118,118,128,0.12)`), `ghost` is
  plain tint text, `destructive-outline` is red text on gray fill. Small buttons
  are capsules; large ones are 50pt with 17pt semibold labels.
- **Segmented controls**: white thumb on a translucent gray track (dark mode: gray
  thumb). Never a black selected state.
- **Filter chips**: selected chips are tint-filled capsules with `onAccent` text.
- **Tab bar**: floating frosted capsule, tint for the active tab.
- **Calendar**: the selected day is a label-colored square (like Apple Calendar);
  today is outlined in tint.
- **Text fields**: at least 44pt tall with 16px text. Smaller text makes iOS Safari
  zoom the whole page when the field is focused.
- **Dates**: never ask people to type a date. Use `components/ui/DateField`: the
  iOS compact date button (`@expo/ui` DateTimePicker), the Material date dialog
  on Android, and the browser's own `<input type="date">` on web
  (`DateField.web.tsx`). Quick chips ("Today", "+7 days") sit underneath.
- **Switches**: tint track, white thumb (`SWITCH_THUMB`). On web, pass
  `activeThumbColor` too, or react-native-web draws the thumb teal.
- **Sheets** (`components/ui/AnimatedModalShell`): the modal shows whenever
  `visible` is true; internal `mounted` state only keeps it on screen during
  the exit animation. Inset lists inside a dark sheet use `surfaceStrong`,
  because the sheet itself is `surfaceElevated`.

## Landing page

`src/app/index.tsx` is one centered column (at most 680pt) that reads like an
Apple support page, not a SaaS template:

1. Hero: Trak, one plain headline, one sentence, "Open Subtrak" and (web, not
   installed) "Install the app", then a one-line footnote.
2. A preview card of next charges, labeled as sample data.
3. "What Subtrak does": a grouped list. Every line must be true of the app today.
4. "What do you pay each month?": service chips (no per-chip prices), a running
   monthly and yearly total, and a footnote that prices are typical and other
   currencies use fixed rates.
5. "Private by design", then a closing line with the free limit. Wide screens add
   a QR code to open Subtrak on a phone.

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
| `celebrate` | a plan was cancelled, money kept, or Trak was tapped |
| `chill` | nothing tracked yet |
| `confused` | not found or error |

**Anatomy**: neutral black fur (`#1C1C1E`, dark `#2C2C2E` with a `#636366` rim),
white eyes with a highlight, coral nose `#FF8C73`, gray whiskers, and a green collar
band with a charm (orange when alert).

**Life** (shared hook `components/trak/useTrakIdle.ts`):

- **Blink**: every 2.6–5.8s, 120ms, with an occasional double blink.
- **Idle glances**: on phones; web follows the pointer when `trackCursor` is set.
- **Breathing**: 3.4s scale from the floor up.
- **Tail sway**: around the tail root, with tempo by mood (celebrate fast, alert slow).
- **Tap**: hop, happy face for 1s, and a light haptic (`lib/haptics.ts`).
- All idle motion is off under Reduce Motion and on Traks smaller than 30px.

**Voice**: Trak talks only in the speech bubble. The bubble holds a short bold
title (13/600, colored by tone) and one sentence of at most two lines. One fact,
plain words: "ChatGPT Plus trial ends in 2 days, then bills $20.00."

## Accessibility

- Text contrast is at least 4.5:1 for body text and 3:1 for large text, in both themes.
- Hit targets are at least 44×44pt. Every pressable has `accessibilityRole` and a label;
  section titles use `accessibilityRole="header"`.
- Decorative SVGs are hidden from assistive tech. Trak's button is labeled
  "Trak, the Subtrak cat".
- `useReducedMotion()` gates every non-essential animation.

## Logic the UI depends on

- Trials: use `getEffectiveChargeDate`, `isTrialActive` and `isTrialEndOccurrence`
  from `lib/money.ts`. An expired trial is a paid plan that renews from its trial
  end date.
- Navigation: use `goBackOr()` from `lib/navigation.ts`, never bare
  `router.back()`, so deep-linked screens can still go back.
- Features that only exist on one platform (such as `.ics` download on web) must
  say so on the others, never fake success.
- Pro is not on sale. `ProPreviewModal` lists `PRO_FEATURES` as planned, and only
  things the free app does not already do. Never collect an email or say a spot is
  "reserved" without a server that receives it. When the free limit blocks an
  add, show `LIMIT_REACHED_MESSAGE`, which says how to free a slot.
- Currency conversion uses fixed rates from `data/currencies.ts`. Any screen that
  converts must not imply live rates.
