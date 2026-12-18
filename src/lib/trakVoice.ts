/**
 * How Trak's chirp moves when you tap him again and again: quick taps climb
 * a little, as if he is getting excited, and a pause settles him back down.
 * Each chirp also wobbles slightly so a run of taps never sounds machine-made.
 */
export interface ChirpStreak {
  lastAt: number;
  streak: number;
}

export const FRESH_STREAK: ChirpStreak = { lastAt: -Infinity, streak: 0 };

/** Taps closer together than this keep the streak going. */
export const STREAK_GAP_MS = 900;
const STEP = 0.025;
const MAX_STEPS = 6;
const WOBBLE = 0.03;

export function nextChirp(
  previous: ChirpStreak,
  now: number,
  random: () => number = Math.random
): { pitch: number; streak: ChirpStreak } {
  const streak = now - previous.lastAt <= STREAK_GAP_MS ? previous.streak + 1 : 0;
  const climb = 1 + Math.min(streak, MAX_STEPS) * STEP;
  const wobble = 1 + (random() * 2 - 1) * WOBBLE;
  return { pitch: climb * wobble, streak: { lastAt: now, streak } };
}
