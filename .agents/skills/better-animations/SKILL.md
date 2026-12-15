---
name: better-animations
description: Design and implement UI motion for state transitions, gesture feedback, changing values and reduced motion. Use for timing, easing and interruptions when movement feels slow, jumpy or hard to follow.
license: MIT
---

# Better Animations

Identify the input, the old and new visual states, and the one relationship motion should explain. Match the project's existing transitions and motion tokens. In a new project, start with the platform's built-in animation support and the simplest movement that conveys the change.

Coordinate with the interaction design. Make each state correct with animations disabled, then animate the visual change. Keep validation, focus and action completion independent of animation timing.

## Choose the motion

- Skip decorative animation for typing, key repeat, rapid selection and adjacent tooltips. Input must be acknowledged immediately.
- For a small press, try compressing the visible child to 0.97 over 100–140 ms while its hit area stays fixed. A color change can work better for a large surface.
- For a popover, try a 160–220 ms ease-out from about 0.96 scale. Derive its origin from the final placement after any collision flip. Avoid scaling text from zero.
- Ease both ends of on-screen travel. For a dismissal, reverse toward the trigger or accelerate offscreen according to where the object goes. Tune timing to distance and frequency.
- Carry one recognizable element through a morph. Keep the label readable. For values, reserve the widest expected width, roll digits only when direction helps, and expose one final value to assistive technology.
- Stagger related items in reading order with a bounded total delay. Keep all actions usable. Reserve arcs, anticipation, stretch and shadow for gestures that explain physical contact.
- Treat these timings as starting points. Match an established product curve when it already communicates the same change.

## Apply the principles

Read [the motion principles](references/principles.json) for the specific transition. Use the check and exception for the behavior you are changing.

- An anchored surface appears detached. Keep the anchor stationary, account for an upward flip and compare the first and last frames. Remove stray translation before adding a spring.
- A changing value makes its neighbors jump. Reserve the unit and action positions first. Roll only changed digits and crossfade icon swaps in one fixed box. A very short blur can hide mismatched silhouettes when it stays legible.
- Repeated input feels slow. Remove per-key transitions first. Retarget active movement, then inspect whether a stagger or a slow spring is still delaying the last item.
- A gesture feels weightless. Map the drag directly to the held object. Try a small tilt and softer shadow on pickup, then a single settle on release. Preserve the resting size and return cleanly on cancellation.

## Verify interruptions

Reverse in the middle of travel and repeat quickly. Retarget from the visible position, preserve velocity where useful and cancel stale completion handlers. Check for layout reads during animation, clipping, text jitter and accidental remounts. Prefer transforms and opacity when they express the intended change.

With reduced motion, remove travel, elastic overshoot and decorative loops. Keep state, focus and feedback legible. Stop offscreen work. Report the interaction tested and any unverified device or performance claims.
