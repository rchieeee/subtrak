import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AppState, Platform } from 'react-native';
import {
  cancelAnimation,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { GLANCES, gazeToward, type Point } from './geometry';
import { isAppForeground } from './lifecycle';
import { EASE_OUT, SPRING, saccadeMs } from './motion';

/**
 * True while the browser tab is visible (web) or the app is in the foreground
 * (iOS/Android). Used to pause Trak's ambient timers and animations off-screen.
 */
export function useAppActive(): boolean {
  const [active, setActive] = useState<boolean>(() => {
    if (Platform.OS === 'web') {
      const vis = typeof document !== 'undefined' ? document.visibilityState : 'visible';
      return isAppForeground('web', vis);
    }
    return isAppForeground(Platform.OS, undefined, AppState.currentState);
  });

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return;
      const sync = () => setActive(isAppForeground('web', document.visibilityState));
      sync();
      document.addEventListener('visibilitychange', sync);
      return () => document.removeEventListener('visibilitychange', sync);
    }

    const sub = AppState.addEventListener('change', (next) => {
      setActive(isAppForeground(Platform.OS, undefined, next));
    });
    return () => sub.remove();
  }, []);

  return active;
}

/** Trak's resting pose for the current mood. */
export interface TrakRest {
  tilt: number;
  earL: number;
  earR: number;
}

export interface TrakLife {
  /** 1 = eyes open, near 0 = shut. */
  blink: SharedValue<number>;
  /** Where the eyes point, -1…1 on each axis. */
  gazeX: SharedValue<number>;
  gazeY: SharedValue<number>;
  /** Head tilt, degrees. */
  tilt: SharedValue<number>;
  /** Ear angles, degrees. */
  earL: SharedValue<number>;
  earR: SharedValue<number>;
  /** Look at a gaze target. `saccade` jumps like real eyes; `pursuit` follows. */
  lookAt: (target: Point, mode: 'saccade' | 'pursuit') => void;
  /** Look toward an offset in px from the eyes; `reach` px means fully aside. */
  lookToward: (dx: number, dy: number, reach: number, mode: 'saccade' | 'pursuit') => void;
  blinkNow: () => void;
  twitch: (side: 'left' | 'right') => void;
  /** Hold off idle glances for a while (someone is pointing at him). */
  hold: (ms: number) => void;
}

/** Degrees the head turns when the eyes look fully to one side. */
const HEAD_FOLLOW = 4;

/**
 * Gives Trak a pulse without re-rendering React: blinks (2.6–5.8 s apart,
 * sometimes doubled), glances that jump like real eyes with the head turning
 * after them, and an ear that flicks now and then. Everything moves through
 * shared values, so only the few views involved update, on the UI thread on
 * iOS and Android.
 *
 * `enabled` is false under reduced motion or when Trak is drawn too small to
 * notice; he then holds his resting pose. `eyesOpen` is false while he sleeps:
 * no blinks or glances, but an ear still twitches in a dream.
 */
export function useTrakLife({
  enabled,
  rest,
  eyesOpen,
}: {
  enabled: boolean;
  rest: TrakRest;
  eyesOpen: boolean;
}): TrakLife {
  const blink = useSharedValue(1);
  const gazeX = useSharedValue(0);
  const gazeY = useSharedValue(0);
  const tilt = useSharedValue(rest.tilt);
  const earL = useSharedValue(rest.earL);
  const earR = useSharedValue(rest.earR);

  const restRef = useRef<TrakRest>(rest);
  const enabledRef = useRef(enabled);
  const holdUntilRef = useRef(0);

  const life = useMemo<TrakLife>(() => {
    const lookAt = (target: Point, mode: 'saccade' | 'pursuit') => {
      if (!enabledRef.current) return;
      if (mode === 'saccade') {
        const distance = Math.hypot(target.x - gazeX.get(), target.y - gazeY.get());
        const config = { duration: saccadeMs(distance), easing: EASE_OUT };
        gazeX.set(withTiming(target.x, config));
        gazeY.set(withTiming(target.y, config));
      } else {
        gazeX.set(withSpring(target.x, SPRING.pursuit));
        gazeY.set(withSpring(target.y, SPRING.pursuit));
      }
      tilt.set(withSpring(restRef.current.tilt + target.x * HEAD_FOLLOW, SPRING.head));
    };

    return {
      blink,
      gazeX,
      gazeY,
      tilt,
      earL,
      earR,
      lookAt,
      lookToward: (dx, dy, reach, mode) => lookAt(gazeToward(dx, dy, reach), mode),
      blinkNow: () => {
        if (!enabledRef.current) return;
        // Lids close fast and open a little slower, like a real blink.
        blink.set(
          withSequence(
            withTiming(0.08, { duration: 70 }),
            withTiming(1, { duration: 130, easing: EASE_OUT })
          )
        );
      },
      twitch: (side) => {
        if (!enabledRef.current) return;
        const ear = side === 'left' ? earL : earR;
        const at = side === 'left' ? restRef.current.earL : restRef.current.earR;
        const flick = side === 'left' ? -12 : 12;
        ear.set(
          withSequence(
            withTiming(at + flick, { duration: 70, easing: EASE_OUT }),
            withSpring(at, SPRING.ear)
          )
        );
      },
      hold: (ms) => {
        holdUntilRef.current = Date.now() + ms;
      },
    };
  }, [blink, gazeX, gazeY, tilt, earL, earR]);

  // A new mood settles into its resting pose; the ears overshoot a touch.
  useEffect(() => {
    restRef.current = { tilt: rest.tilt, earL: rest.earL, earR: rest.earR };
    if (!enabled) {
      tilt.set(rest.tilt);
      earL.set(rest.earL);
      earR.set(rest.earR);
      return;
    }
    earL.set(withSpring(rest.earL, SPRING.ear));
    earR.set(withSpring(rest.earR, SPRING.ear));
    tilt.set(withSpring(rest.tilt + gazeX.get() * HEAD_FOLLOW, SPRING.head));
  }, [rest.tilt, rest.earL, rest.earR, enabled, tilt, earL, earR, gazeX]);

  // Idle life: blinks, glances and ear flicks on loose, natural timers.
  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      cancelAnimation(blink);
      cancelAnimation(gazeX);
      cancelAnimation(gazeY);
      blink.set(1);
      gazeX.set(0);
      gazeY.set(0);
      return;
    }

    let alive = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        if (alive) fn();
      }, ms);
      timers.add(id);
    };

    const scheduleBlink = () => {
      later(() => {
        life.blinkNow();
        // About one blink in five comes as a quick double.
        if (Math.random() < 0.22) later(life.blinkNow, 260);
        scheduleBlink();
      }, 2600 + Math.random() * 3200);
    };

    const scheduleGlance = () => {
      later(() => {
        if (Date.now() >= holdUntilRef.current) {
          const from = { x: gazeX.get(), y: gazeY.get() };
          let target = GLANCES[Math.floor(Math.random() * GLANCES.length)];
          if (target.x === from.x && target.y === from.y) {
            target = GLANCES[(GLANCES.indexOf(target) + 2) % GLANCES.length];
          }
          life.lookAt(target, 'saccade');
          // Big eye movements often come with a blink.
          if (Math.hypot(target.x - from.x, target.y - from.y) > 0.9 && Math.random() < 0.45) {
            life.blinkNow();
          }
        }
        scheduleGlance();
      }, 2400 + Math.random() * 2800);
    };

    const scheduleTwitch = () => {
      later(() => {
        life.twitch(Math.random() < 0.5 ? 'left' : 'right');
        scheduleTwitch();
      }, 5200 + Math.random() * 6200);
    };

    if (eyesOpen) {
      scheduleBlink();
      scheduleGlance();
    } else {
      gazeX.set(withTiming(0, { duration: 300 }));
      gazeY.set(withTiming(0, { duration: 300 }));
    }
    scheduleTwitch();

    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, [enabled, eyesOpen, life, blink, gazeX, gazeY]);

  return life;
}

/**
 * On the web, Trak's eyes follow the pointer, with the head turning after
 * them. `eyes` is where his eyes sit in the view, as fractions of its width
 * and height. Off on phones (there is no hover) and under reduced motion.
 */
export function usePointerGaze(
  ref: RefObject<unknown>,
  life: TrakLife,
  { enabled, eyes, reach }: { enabled: boolean; eyes: Point; reach: number }
): void {
  const { x: fx, y: fy } = eyes;
  useEffect(() => {
    if (!enabled || Platform.OS !== 'web' || typeof window === 'undefined') return;

    let frame: number | null = null;
    let latest: PointerEvent | null = null;

    const onMove = (event: PointerEvent) => {
      latest = event;
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        const node = ref.current as { getBoundingClientRect?: () => DOMRect } | null;
        const rect = node?.getBoundingClientRect?.();
        if (!rect || rect.width === 0 || !latest) return;
        const dx = latest.clientX - (rect.left + rect.width * fx);
        const dy = latest.clientY - (rect.top + rect.height * fy);
        life.lookToward(dx, dy, reach, 'pursuit');
        life.hold(2600);
      });
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [enabled, fx, fy, reach, life, ref]);
}
