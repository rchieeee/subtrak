import { useEffect, useState } from 'react';

export interface TrakGaze {
  /** -1 (looking left) … 1 (looking right) */
  x: number;
  /** -1 (looking up) … 1 (looking down) */
  y: number;
}

const CENTER: TrakGaze = { x: 0, y: 0 };

// Where Trak glances when nobody is pointing at it. Mostly center, so the
// glances read as curiosity rather than restlessness.
const GLANCES: TrakGaze[] = [
  CENTER,
  CENTER,
  { x: -0.9, y: 0.15 },
  { x: 0.9, y: 0.15 },
  { x: 0.5, y: 0.6 },
  { x: -0.3, y: -0.5 },
];

/**
 * Gives Trak a pulse: natural blinks (2.6–5.8s apart, sometimes a double
 * blink) and slow idle glances. Everything is timer driven and cheap, a couple
 * of re-renders every few seconds, and fully off when `enabled` is false
 * (reduced motion, or Trak drawn too small to notice).
 */
export function useTrakIdle(enabled: boolean): { blinking: boolean; idleGaze: TrakGaze } {
  const [blinking, setBlinking] = useState(false);
  const [idleGaze, setIdleGaze] = useState<TrakGaze>(CENTER);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const later = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        if (alive) fn();
      }, ms);
      timers.add(id);
    };

    const blinkOnce = (after: () => void) => {
      setBlinking(true);
      later(() => {
        setBlinking(false);
        after();
      }, 120);
    };

    const scheduleBlink = () => {
      later(() => {
        blinkOnce(() => {
          if (Math.random() < 0.22) {
            later(() => blinkOnce(scheduleBlink), 150);
          } else {
            scheduleBlink();
          }
        });
      }, 2600 + Math.random() * 3200);
    };

    const scheduleGlance = () => {
      later(() => {
        setIdleGaze(GLANCES[Math.floor(Math.random() * GLANCES.length)]);
        scheduleGlance();
      }, 2400 + Math.random() * 2800);
    };

    scheduleBlink();
    scheduleGlance();

    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, [enabled]);

  return {
    blinking: enabled && blinking,
    idleGaze: enabled ? idleGaze : CENTER,
  };
}
