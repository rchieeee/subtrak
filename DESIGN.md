---
version: 3.1
name: Subtrak
description: Precision Warm Neutral design system — calm editorial craft, WCAG AA contrast, Shipbits motion & interaction rigor, and pre-renewal alert clarity.
colors:
  page-default: "#F7F6F3"
  surface-default: "#FFFFFF"
  surface-subtle: "#F2F1ED"
  surface-strong: "#EAE8E2"
  fill-inverse: "#141413"
  content-primary: "#141413"
  content-secondary: "#5E5C56"
  content-muted: "#6B6860"
  content-inverse: "#FFFFFF"
  line-default: "#E6E4DD"
  line-strong: "#D5D2C9"
  accent-savings: "#059669"
  warning-trial: "#B45309"
  danger-destructive: "#DC2626"
motion:
  press: 110ms
  swap: 150ms
  exit: 160ms
  enter: 200ms
  move: 220ms
  panel: 230ms
  toastEnter: 240ms
  toastExit: 180ms
typography:
  sans:
    fontFamily: Plus Jakarta Sans
  mono:
    fontFamily: JetBrains Mono
  h1:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: 700
    lineHeight: 1.16
    letterSpacing: -1.1px
  h2:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.27
    letterSpacing: -0.55px
  section:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.5
  meta:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.4
rounded:
  sm: 6px
  outer: 16px
  inner: 10px
  control: 10px
  modal: 20px
  pill: 999px
---

## Overview

**Precision Warm Neutral (v3.1)** combines warm editorial restraint (`#F7F6F3` canvas light / `#0E0E0D` dark) with crisp `1px` architectural borders, unified hairline-divided containers (zero nested card-inside-card stacks), **Plus Jakarta Sans** (`400`–`700`) typography, WCAG AA contrast (`#6B6860` light muted / `#8F8C84` dark muted, >= 4.5:1 on surfaces), and **Emerald (`#059669` / `#10B981`)** reserved strictly for savings and confirmation cues.

## Shipbits System Principles

- **Better Interface:** Clear reading order (price, billing cadence, action), recognizable controls with explicit count/status labels, progressive disclosure (`CollapsibleSection` for category breakdowns & optional form details), Von Restorff priority separation (`Snip & save` win vs `Delete permanently`), and reflow-safe `minWidth: 0` wrapping down to `320px`.
- **Better Animations:** Calibrated timings (`src/theme/motion.ts`), stationary outer hit targets (`Button` scales only the inner graphic to `0.97` over `110ms`), sliding `SegmentedControl` thumbs (`220ms` interruptible ease-in-out), directional `RollingNumber` tabular digits, `SymbolSwap` fixed-box crossfades, and strict `useReducedMotion` compliance.
- **Better Interactions:** Universal Undo recovery (`ToastProvider` + `ToastStack` anchored cleanly above bottom tabs with pause-on-hover and single-invocation Undo for cancel, delete, check-in, payment tag removal, sample load, and reset), accessible focus capture & return on modals (`AnimatedModalShell`), explicit error icons beside field errors (`FormField`), and touch/keyboard parity (`Undo` always visible on snipped stubs).

## Structural & Craft Rules

- **Zero curved dividers:** Rows never combine `borderRadius` with `borderBottomWidth`. All list items sit inside `overflow: 'hidden'` cards separated by straight `HairlineDivider` elements (inset past badges on subscription/timeline lists).
- **Disciplined radii:** `outer: 16`, `inner: 10`, `control: 10`, `segmentOuter: 10`, `segmentInner: 7`, `modal: 20`. Reserve `999px` pill radius strictly for compact status pills.
- **Outside headings:** Grouped lists use quiet `13px` `'600'` labels above the container (`Upcoming in 30 days`, `By category`, `Preferences`, `Data & backup`).
- **Pre-renewal alerts:** Featured interactively in `RenewalAlertShowcase.tsx` on the Landing Hero (`7d before` | `3d before` | `Tomorrow` | `Due today` + live catch demo) and backed by real RFC 5545 `.ics` Calendar alarms (`src/lib/calendarAlert.ts`) in `detail.tsx`.

## Mascot — Trak

- Pure `react-native-svg` character (`SubtrakMascot.tsx`) appearing in 6 purposeful moments (`calm`, `curious`, `alert`, `celebrate`, `chill`, `confused`) plus compact `RenewalAlertShowcase` preview.
- Always uses `'aria-hidden': true` on web, native-only accessibility hiding on iOS/Android, and SVG `transform="rotate(... 48 44)"` on tilted heads.
