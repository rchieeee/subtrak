/**
 * Trak's colours. Fur sits on the system near-blacks; the collar uses the
 * system green and orange, the same hues as `accent` and `warning`.
 */
export interface TrakPalette {
  fur: string;
  /** Outline in dark mode so the black cat reads on a black screen. */
  furStroke: string | undefined;
  innerEar: string;
  whisker: string;
  eyeWhite: string;
  pupil: string;
  nose: string;
  shadow: string;
  green: string;
  orange: string;
  /** Marks that are not good or bad news: "?" and "z". */
  meta: string;
}

export function trakPalette(isDark: boolean, meta: string): TrakPalette {
  return {
    fur: isDark ? '#2C2C2E' : '#1C1C1E',
    furStroke: isDark ? '#636366' : undefined,
    innerEar: isDark ? '#48484A' : '#3A3A3C',
    whisker: isDark ? '#7C7C80' : '#AEAEB2',
    eyeWhite: '#FFFFFF',
    pupil: '#1C1C1E',
    nose: '#FF8C73',
    shadow: isDark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(0, 0, 0, 0.08)',
    green: isDark ? '#30D158' : '#34C759',
    orange: isDark ? '#FF9F0A' : '#FF9500',
    meta,
  };
}

/** Dark-mode outline width, in drawing units. */
export const OUTLINE = 1.5;
