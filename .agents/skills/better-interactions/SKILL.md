---
name: better-interactions
description: Design or test UI behavior across keyboard, touch and pointer. Use for focus management, drag alternatives, form validation, pending states, error recovery and undo.
license: MIT
---

# Better Interactions

Follow the requested action from first input to its outcome. Inspect the project's existing controls, focus conventions and real data flow. In a new project, start with accessible platform controls and their standard keyboard behavior.

Identify which step commits a change and which steps can safely be cancelled. Define the feedback and focus destination for each outcome so the layout and motion can communicate it. Keep the scope local to the requested flow.

## Make each path work

- Keep a stable hit area while the graphic inside reacts. Prefer a comfortable 44 by 44 CSS pixel target for frequent touch controls when practical. Check nearby targets for overlap and respect applicable WCAG target size exceptions.
- Give a visible route for touch and keyboard. Hover can enhance an existing action. When a menu or modal opens, use its accessible primitive, check initial focus, Escape and return to the opener. Trap focus only in a modal.
- Give drag actions a tap and keyboard alternative. Use resistance at real limits, snap to useful positions and cancel cleanly on Escape or lost pointer capture.
- Validate once an answer can be judged. Keep entered values and selected options. Put a specific correction beside its field and link it programmatically. Clear stale errors as the value becomes valid. Feedback must make sense without color, shaking or sound.
- Acknowledge a press locally. Distinguish pending from confirmed and prevent duplicate submissions. Present measured progress only when the total is known. For an unknown wait, name the operation. Skip artificial delays and false completion.
- State what changed and the next useful action. Keep a failed draft recoverable. If a request may already have committed, resolve its status before retrying. Use live announcements for meaningful updates without announcing every frame.

## Apply the principles

Read [the interaction principles](references/principles.json) and apply the relevant check to the actual task. Use the exceptions to avoid adding friction.

- A target is hard to acquire. Apply Fitts’s law by enlarging the reachable area or reducing travel. Check the outer edges with a pointer and a thumb.
- Feedback is easy to miss. Account for change blindness by placing a persistent cue beside the action. Treat the Doherty threshold as a reminder to respond promptly. Choose animation duration separately from response latency.
- A wait feels uncertain. Use the goal gradient to show real remaining work where it is measurable. Explain genuine steps in a long operation. The labor illusion never justifies inventing work.
- The last step leaves people uncertain. Use the peak–end rule to review the final state, preserve a receipt or recovery action and repair the worst friction earlier in the flow.

## Verify the full path

Try rapid input, keyboard only, touch, reduced motion, success and a recoverable failure. Use local fixtures or existing test doubles for external actions. Separate observed behavior from simulated behavior. Report the tested outcome and any path you could not verify.
