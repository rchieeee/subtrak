/**
 * The physics behind a sheet you can drag, after Apple's "Designing Fluid
 * Interfaces" (WWDC 2018): the sheet follows the finger 1:1, resists softly
 * past its open position, and on release goes where the throw was heading.
 */

/**
 * How far a throw carries before it comes to rest, in px, for a release
 * velocity in px/s. This is Apple's projection (exponential deceleration, as
 * in scrolling), not the textbook v²/2a.
 */
export function projectMomentum(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Progressive resistance past a boundary: the further past it, the less the
 * sheet follows. Keeps the sign of the overshoot.
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0 || overshoot === 0) return 0;
  const distance = Math.abs(overshoot);
  const resisted = (distance * dimension * constant) / (dimension + constant * distance);
  return Math.sign(overshoot) * resisted;
}

/**
 * Where the sheet sits for a finger offset (positive is down): 1:1 going down,
 * rubber-banded going up past fully open.
 */
export function sheetDragOffset(fingerOffset: number, sheetHeight: number): number {
  return fingerOffset >= 0 ? fingerOffset : rubberband(fingerOffset, sheetHeight);
}

/**
 * On release, close if the throw would carry the sheet past half its height:
 * the nearer of the two resting places (open or closed) to where it's going.
 */
export function shouldDismissSheet(offset: number, velocity: number, sheetHeight: number): boolean {
  if (sheetHeight <= 0) return false;
  return offset + projectMomentum(velocity) > sheetHeight / 2;
}

export interface DragSample {
  /** Finger position, px. */
  y: number;
  /** When it was there, ms. */
  t: number;
}

/**
 * The finger's speed at release, in px/s, from its last moves. Only the most
 * recent `windowMs` count, so a drag that stopped before lifting has no throw.
 */
export function releaseVelocity(samples: readonly DragSample[], now: number, windowMs = 100): number {
  const recent = samples.filter((s) => now - s.t <= windowMs);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return ((last.y - first.y) / dt) * 1000;
}
