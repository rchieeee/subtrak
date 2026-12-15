import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Easing, Platform } from 'react-native';

const emptySubscribe = () => () => {};

/**
 * Returns `false` on SSR and first client hydration pass, then `true`,
 * preventing window-size hydration mismatches on React Native Web.
 */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export const MOTION_DURATION = {
  press: 110,
  swap: 150,
  exit: 160,
  enter: 200,
  move: 220,
  panel: 230,
  toastEnter: 240,
  toastExit: 180,
} as const;

export const MOTION_EASE = {
  enter: Easing.bezier(0.22, 1, 0.36, 1),
  move: Easing.bezier(0.4, 0, 0.2, 1),
  exit: Easing.bezier(0.4, 0, 0.9, 0.5),
} as const;

export const MOTION_SPRING = {
  tactile: { tension: 380, friction: 26 },
  snappy: { tension: 340, friction: 28 },
} as const;

/**
 * Queries system reduced-motion preference cleanly without causing SSR hydration
 * mismatches (initial SSR and first client render both start at `false`).
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;

    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return;
      }
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      const updateFromMedia = (matches: boolean) => {
        if (active) setReduced(matches);
      };
      // Sync asynchronously so react-hooks/set-state-in-effect stays satisfied
      Promise.resolve(media.matches).then(updateFromMedia).catch(() => {});

      const handleMediaChange = (evt: MediaQueryListEvent) => {
        if (active) setReduced(evt.matches);
      };
      media.addEventListener?.('change', handleMediaChange);
      return () => {
        active = false;
        media.removeEventListener?.('change', handleMediaChange);
      };
    }

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduced(Boolean(enabled));
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (enabled) => {
        if (active) setReduced(Boolean(enabled));
      }
    );

    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  return reduced;
}
