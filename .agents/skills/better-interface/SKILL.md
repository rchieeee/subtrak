---
name: better-interface
description: Design or review a product screen for visual hierarchy, recognizable controls, progressive disclosure and responsive layout. Use when people need to find, compare or understand choices.
license: MIT
---

# Better Interface

Identify what someone is trying to decide, what they need to compare and which action commits the decision. Match a neighboring screen's typography, spacing, primitives and accessible behavior. On a new project, start with realistic content and a small set of reusable text styles and spacing values. Test the narrow layout before adding decoration.

When the request also covers behavior or motion, use this skill for reading order and emphasis. Keep those choices intact through loading, errors and transitions.

## Make the decision legible

- Sketch the reading order in words. For plan selection, keep the price, period, actual charge and action in that order. For access changes, keep the person, current role and permissions together.
- Use one strong emphasis for a primary decision. Try spacing and type weight before decorative surfaces. Check the hierarchy in grayscale. Give equally valid choices equal weight and keep decline visible.
- Show the current value with the same control people already use elsewhere. Label ambiguous icons. Put examples, recent choices or consequences where they help someone choose.
- Group by task. Hide secondary settings when the summary still makes sense alone. Expose required steps and costs before commitment. Avoid arbitrary limits on menu length.
- Let content take the remaining width after reserving the action and its hit area. Try a long localized label, a real empty state and a narrow or zoomed viewport before truncating text.

## Apply the principles

Read [the interface principles](references/principles.json) and use the entries that match the screen. Each includes a decision, an exception and a test. Apply the test to the requested feature.

- A control looks decorative or its purpose is ambiguous. Use Jakob’s law and recognition over recall to restore the product’s familiar affordance and name the result of choosing it.
- A form feels crowded. Use Hick’s law to look for competing decisions. Group related fields, keep the common path visible and disclose optional settings when they become relevant. Miller’s memory research gives no fixed menu length.
- Everything looks equally important. Use the Von Restorff effect to distinguish the next action. Preserve readable alternatives. A beautiful screen can still be hard to use, so check an actual task at narrow widths.

## Verify the result

At desktop and narrow widths, locate the current value and primary action without relying on color or hover. Tab through in visual order and check that labels, focus and actions remain visible at zoom. Check text contrast against the actual surface. For WCAG AA, aim for 4.5 to 1 for ordinary text and 3 to 1 for qualifying large text, subject to the applicable exceptions.

For an implementation request, apply the smallest change that fixes the decision. For a review, identify the confusing step and the concrete change that would resolve it. Say what you actually tested.
