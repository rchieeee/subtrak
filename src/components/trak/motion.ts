import { css, Easing } from 'react-native-reanimated';

/**
 * Trak's motion vocabulary. Loops (breathing, tail, floating marks) are CSS
 * animations: compositor work on the web, the UI thread on iOS and Android,
 * so they keep running while JavaScript is busy. Reactions (blinks, glances,
 * hops) are shared values with springs, so a new touch always starts from
 * wherever Trak is right now.
 */

/** Strong ease-out for things arriving. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** Gravity: a fall gathers speed. Character motion only, never UI. */
export const GRAVITY = Easing.bezier(0.5, 0, 0.9, 0.5);

export const SPRING = {
  /** Eyes following a moving pointer (smooth pursuit). */
  pursuit: { duration: 240, dampingRatio: 1 },
  /** The head turns after the eyes, slower: eyes lead, head follows. */
  head: { duration: 720, dampingRatio: 1 },
  /** Ears overshoot a little and wobble back: follow-through. */
  ear: { duration: 560, dampingRatio: 0.42 },
  /** Body jiggle after landing. */
  land: { duration: 560, dampingRatio: 0.4 },
  /** Settle without overshoot. */
  settle: { duration: 380, dampingRatio: 1 },
  /** Rising into view from behind a card, with a little pop. */
  peek: { duration: 640, dampingRatio: 0.74 },
  /** Arriving on screen. */
  enter: { duration: 520, dampingRatio: 0.78 },
} as const;

/** A saccade: eyes jump to a new target, quicker for short hops. */
export function saccadeMs(distance: number): number {
  return Math.round(70 + Math.min(1.6, distance) * 45);
}

// ─── Keyframes ─────────────────────────────────────────────────────────────

/** Breathing, from the feet: chest rises, head lifts with it. */
export const BREATHE = css.keyframes({
  from: { transform: [{ scaleY: 1 }] },
  to: { transform: [{ scaleY: 1.03 }] },
});

const swingCache = new Map<string, ReturnType<typeof css.keyframes>>();

/** A tail swing between two angles; cached so each pair is defined once. */
export function swing(from: number, to: number): ReturnType<typeof css.keyframes> {
  const key = `${from}:${to}`;
  let rule = swingCache.get(key);
  if (!rule) {
    rule = css.keyframes({
      from: { transform: [{ rotate: `${from}deg` }] },
      to: { transform: [{ rotate: `${to}deg` }] },
    });
    swingCache.set(key, rule);
  }
  return rule;
}

/** A mark (!, +, ?) popping into place once. */
export const POP = css.keyframes({
  '0%': { opacity: 0, transform: [{ scale: 0.4 }, { rotate: '-18deg' }] },
  '60%': { opacity: 1, transform: [{ scale: 1.18 }, { rotate: '6deg' }] },
  '100%': { opacity: 1, transform: [{ scale: 1 }, { rotate: '0deg' }] },
});

const floatCache = new Map<number, ReturnType<typeof css.keyframes>>();

/** A sleepy "z" drifting up and fading; `rise` in px. */
export function floatUp(rise: number): ReturnType<typeof css.keyframes> {
  const key = Math.round(rise * 10) / 10;
  let rule = floatCache.get(key);
  if (!rule) {
    rule = css.keyframes({
      '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.55 }] },
      '22%': { opacity: 1, transform: [{ translateX: key * 0.08 }, { translateY: -key * 0.2 }, { scale: 0.8 }] },
      '100%': { opacity: 0, transform: [{ translateX: key * 0.35 }, { translateY: -key }, { scale: 1.12 }] },
    });
    floatCache.set(key, rule);
  }
  return rule;
}

const bobCache = new Map<number, ReturnType<typeof css.keyframes>>();

/** A gentle up-and-down for the confused "?"; `lift` in px. */
export function bob(lift: number): ReturnType<typeof css.keyframes> {
  const key = Math.round(lift * 10) / 10;
  let rule = bobCache.get(key);
  if (!rule) {
    rule = css.keyframes({
      from: { transform: [{ translateY: 0 }] },
      to: { transform: [{ translateY: -key }] },
    });
    bobCache.set(key, rule);
  }
  return rule;
}
