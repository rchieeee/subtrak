/**
 * Trak's drawing, split into the parts that move on their own: ears, head,
 * eyes, pupils, body and a two-piece tail. Pure data and math, so the rig can
 * be tested without React Native.
 *
 * Two head drawings share one face so Trak stays one character:
 * - SEATED: the full cat, drawn in a 96 × 96 box (SubtrakMascot)
 * - PEEK: the wide head that looks over a card's rim, in a 180 × 78 box
 *   (PeekingTrak)
 */

export interface Point {
  x: number;
  y: number;
}

export interface EarGeometry {
  /** Fur shape. Its base tucks under the head so the seam never shows. */
  outer: string;
  /** Inner ear, kept above the head's top edge so it stays visible. */
  inner: string;
  /** Where the ear meets the head: the point it turns around. */
  pivot: Point;
}

export interface FaceGeometry {
  box: { w: number; h: number };
  /** Head without ears. */
  base: string;
  ears: { left: EarGeometry; right: EarGeometry };
  /** The head tilts around the neck. */
  neck: Point;
  eyes: {
    left: Point;
    right: Point;
    r: number;
    rAlert: number;
    pupil: number;
    pupilAlert: number;
    shine: { dx: number; dy: number; r: number };
  };
  nose: Point & { r: number };
  mouth: { calm: string; curious: string; alert: [Point, Point]; happy: string };
  happyEyes: [string, string];
  sleepEyes: [string, string];
  cheeks: { left: Point; right: Point; r: number };
  whiskers: [number, number, number, number][];
  stroke: { whisker: number; blinkEye: number; happyEye: number; mouth: number };
  /** The puzzled face: one eye wide, one squinting under a raised brow. */
  confused?: {
    big: Point & { r: number; pupil: number };
    small: Point & { r: number; pupil: number };
    brow: string;
    mouth: string;
  };
}

/** Mirror a path across the vertical centre line of a box `width` wide. */
export function mirrorPath(d: string, width: number): string {
  // Paths here only use absolute M, L, C, Q, H, V, Z, so every number pair
  // after M/L/C/Q is an x,y pair and H takes x alone.
  const tokens = d.match(/[MLCQHVZ]|-?\d*\.?\d+/g) ?? [];
  const out: string[] = [];
  let command = '';
  let index = 0;
  for (const token of tokens) {
    if (/[MLCQHVZ]/.test(token)) {
      command = token;
      index = 0;
      out.push(token);
      continue;
    }
    const value = Number(token);
    const isX = command === 'H' || (command !== 'V' && index % 2 === 0);
    out.push(String(round(isX ? width - value : value)));
    index += 1;
  }
  return out.join(' ');
}

function mirrorEar(ear: EarGeometry, width: number): EarGeometry {
  return {
    outer: mirrorPath(ear.outer, width),
    inner: mirrorPath(ear.inner, width),
    pivot: { x: round(width - ear.pivot.x), y: ear.pivot.y },
  };
}



function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

// The ear's bottom corners sit inside the head, and its outer edge crosses the
// head's shoulder at an angle, so the join stays clean while the ear turns.
const SEATED_LEFT_EAR: EarGeometry = {
  outer:
    'M 26.4 33.2 C 23.8 29.6 22.9 21.5 23.7 15 C 24.2 11.2 26.4 9 28.6 10.6 C 31.6 12.8 35.4 19 38.2 26.2 L 31.5 30.5 Z',
  inner: 'M 26.6 26 L 26.2 16.6 L 33.6 22.6 Z',
  pivot: { x: 30.5, y: 27.5 },
};

export const SEATED_FACE: FaceGeometry = {
  box: { w: 96, h: 96 },
  base:
    'M 48 23.4 C 56 23.4 63 24.4 67.5 26.4 C 72.5 28.6 75.2 32 74.8 36.5 C 77 50.5 66 59 48 59 C 30 59 19 50.5 21.2 36.5 C 20.8 32 23.5 28.6 28.5 26.4 C 33 24.4 40 23.4 48 23.4 Z',
  ears: { left: SEATED_LEFT_EAR, right: mirrorEar(SEATED_LEFT_EAR, 96) },
  neck: { x: 48, y: 57 },
  eyes: {
    left: { x: 38, y: 39.5 },
    right: { x: 58, y: 39.5 },
    r: 5.4,
    rAlert: 6.1,
    pupil: 3,
    pupilAlert: 2.5,
    shine: { dx: 1.4, dy: -1.9, r: 1.35 },
  },
  nose: { x: 48, y: 45.2, r: 1.9 },
  mouth: {
    calm: 'M 45.2 48.2 Q 48 50.4 50.8 48.2',
    curious: 'M 46.8 48.6 Q 49 49.6 51.2 48.6',
    alert: [
      { x: 45.5, y: 49 },
      { x: 50.5, y: 49 },
    ],
    happy: 'M 44 48 Q 48 52 52 48',
  },
  happyEyes: ['M 33 40.5 Q 38 34.5 43 40.5', 'M 53 40.5 Q 58 34.5 63 40.5'],
  sleepEyes: ['M 33.6 39.6 Q 38 43.6 42.4 39.6', 'M 53.6 39.6 Q 58 43.6 62.4 39.6'],
  cheeks: { left: { x: 30, y: 45 }, right: { x: 66, y: 45 }, r: 2.6 },
  whiskers: [
    [25, 45, 11, 43],
    [25, 49, 12, 50],
    [71, 45, 85, 43],
    [71, 49, 84, 50],
  ],
  stroke: { whisker: 1.3, blinkEye: 2.2, happyEye: 2.8, mouth: 1.5 },
  confused: {
    big: { x: 37.5, y: 40, r: 5.4, pupil: 2.8 },
    small: { x: 58, y: 40, r: 3.4, pupil: 1.8 },
    brow: 'M 53.5 34.5 Q 58.5 32.5 62.5 35',
    mouth: 'M 45.5 49 Q 48 47.6 50.5 49',
  },
};

const PEEK_LEFT_EAR: EarGeometry = {
  outer:
    'M 50.5 38 C 46 33 44.6 20 46.4 12.2 C 47.6 6.6 51.6 4.6 55.2 7.6 C 60.2 11.8 66 18.6 70.4 27.6 L 58 32.5 Z',
  inner: 'M 52.8 27.4 L 52 15.2 L 63 24 Z',
  pivot: { x: 57, y: 27.5 },
};

export const PEEK_FACE: FaceGeometry = {
  box: { w: 180, h: 78 },
  base:
    'M 90 23.5 C 105 23.5 118 24.8 126 27.6 C 133.5 30.2 137.2 35 136.8 43 C 139 64 124 76 90 76 C 56 76 41 64 43.2 43 C 42.8 35 46.5 30.2 54 27.6 C 62 24.8 75 23.5 90 23.5 Z',
  ears: { left: PEEK_LEFT_EAR, right: mirrorEar(PEEK_LEFT_EAR, 180) },
  neck: { x: 90, y: 62 },
  eyes: {
    left: { x: 72, y: 45 },
    right: { x: 108, y: 45 },
    r: 7.8,
    rAlert: 8.8,
    pupil: 4.2,
    pupilAlert: 3.7,
    shine: { dx: 2, dy: -2.8, r: 2 },
  },
  nose: { x: 90, y: 54, r: 2.7 },
  mouth: {
    calm: 'M 85.5 58.5 Q 90 62 94.5 58.5',
    curious: 'M 87 59 Q 90.5 60.6 94 59',
    alert: [
      { x: 86, y: 60 },
      { x: 94, y: 60 },
    ],
    happy: 'M 84 58 Q 90 64 96 58',
  },
  happyEyes: ['M 64 46.5 Q 72 37.5 80 46.5', 'M 100 46.5 Q 108 37.5 116 46.5'],
  sleepEyes: ['M 65 46 Q 72 52 79 46', 'M 101 46 Q 108 52 115 46'],
  cheeks: { left: { x: 58, y: 53 }, right: { x: 122, y: 53 }, r: 3.8 },
  whiskers: [
    [28, 52, 45, 54],
    [26, 60, 44, 59],
    [152, 52, 135, 54],
    [154, 60, 136, 59],
  ],
  stroke: { whisker: 1.8, blinkEye: 3, happyEye: 3.4, mouth: 2.1 },
};

// ─── Seated body ───────────────────────────────────────────────────────────

export const SEATED_BODY = 'M 28 51 C 23 63 23 81 32 83 H 64 C 73 81 73 63 68 51 Z';
export const LYING_BODY = 'M 23 83 C 23 60 36 47 56 48 C 72 49 77 64 75 83 Z';

/** The seated head, scaled down and moved so it rests on the lying body. */
export const LYING_HEAD = { scale: 0.64, x: -12.4, y: 22.6, rotate: -6 };

/** Feet line: squash and stretch happen from here so Trak stays grounded. */
export const FEET_Y = 84;

// ─── Tail ──────────────────────────────────────────────────────────────────

export type TailPose = 'calm' | 'curious' | 'alert' | 'celebrate' | 'confused' | 'lying';

export const TAIL_PATHS: Record<TailPose, string> = {
  calm: 'M 66 78 C 78 78 83 68 80 57',
  curious: 'M 66 78 C 80 76 85 61 76 50',
  alert: 'M 66 78 C 76 74 80 59 80 43',
  celebrate: 'M 66 78 C 80 74 84 58 78 46',
  confused: 'M 66 78 C 76 79 81 73 84 67',
  lying: 'M 69 80 C 80 80 83 71 75 66',
};

export interface TailSplit {
  base: string;
  tip: string;
  root: Point;
  /** Where the tip joins the base: the tip turns around it. */
  joint: Point;
}

/**
 * Split a single-cubic tail (`M x y C x1 y1 x2 y2 x3 y3`) at its middle
 * (de Casteljau), so the tip can swing a beat behind the base.
 */
export function splitTail(d: string): TailSplit {
  const n = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  if (n.length !== 8) throw new Error(`Tail path must be one cubic: ${d}`);
  const [x0, y0, x1, y1, x2, y2, x3, y3] = n;
  const mid = (a: number, b: number) => (a + b) / 2;
  const ax = mid(x0, x1), ay = mid(y0, y1);
  const bx = mid(x1, x2), by = mid(y1, y2);
  const cx = mid(x2, x3), cy = mid(y2, y3);
  const abx = mid(ax, bx), aby = mid(ay, by);
  const bcx = mid(bx, cx), bcy = mid(by, cy);
  const jx = mid(abx, bcx), jy = mid(aby, bcy);
  const f = (v: number) => String(round(v));
  return {
    base: `M ${f(x0)} ${f(y0)} C ${f(ax)} ${f(ay)} ${f(abx)} ${f(aby)} ${f(jx)} ${f(jy)}`,
    tip: `M ${f(jx)} ${f(jy)} C ${f(bcx)} ${f(bcy)} ${f(cx)} ${f(cy)} ${f(x3)} ${f(y3)}`,
    root: { x: x0, y: y0 },
    joint: { x: round(jx), y: round(jy) },
  };
}

// ─── Moods → pose ──────────────────────────────────────────────────────────

export type TrakMood = 'calm' | 'curious' | 'alert' | 'celebrate' | 'chill' | 'confused';
export type FaceKind = 'open' | 'happy' | 'sleep' | 'confused';

export interface MoodPose {
  face: FaceKind;
  /** Bigger eyes and pupils. */
  wide: boolean;
  /** Resting head tilt, degrees (negative leans left). */
  tilt: number;
  /** Resting ear angles, degrees. Positive turns an ear's tip clockwise. */
  ears: { left: number; right: number };
  /** Half a breath, ms: slower when sleepy, quicker when alert. */
  breathMs: number;
  /** Half a tail swing, ms: a happy tail wags fast. */
  tailMs: number;
  /** How far the tail swings, degrees: [base from, base to]. */
  tailSwing: [number, number];
}

export const MOOD_POSES: Record<TrakMood, MoodPose> = {
  calm: { face: 'open', wide: false, tilt: 0, ears: { left: 0, right: 0 }, breathMs: 1700, tailMs: 1500, tailSwing: [-6, 8] },
  curious: { face: 'open', wide: false, tilt: -7, ears: { left: -8, right: 3 }, breathMs: 1500, tailMs: 1100, tailSwing: [-6, 9] },
  alert: { face: 'open', wide: true, tilt: 0, ears: { left: 5, right: -5 }, breathMs: 1250, tailMs: 2200, tailSwing: [-3, 4] },
  celebrate: { face: 'happy', wide: false, tilt: 0, ears: { left: 3, right: -3 }, breathMs: 1300, tailMs: 520, tailSwing: [-8, 10] },
  chill: { face: 'sleep', wide: false, tilt: 0, ears: { left: -9, right: 9 }, breathMs: 2300, tailMs: 2600, tailSwing: [-4, 5] },
  confused: { face: 'confused', wide: false, tilt: 8, ears: { left: -11, right: -2 }, breathMs: 1700, tailMs: 1800, tailSwing: [-5, 6] },
};

// ─── Gaze ──────────────────────────────────────────────────────────────────

/** Where Trak glances on his own: mostly ahead, so it reads as curiosity. */
export const GLANCES: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: -0.9, y: 0.15 },
  { x: 0.9, y: 0.15 },
  { x: 0.5, y: 0.6 },
  { x: -0.3, y: -0.5 },
  { x: 0.15, y: 0.75 },
];

/**
 * Direction from Trak's eyes to a point, as a gaze in -1…1 on each axis.
 * `reach` is the distance (px) at which he looks fully to the side.
 */
export function gazeToward(dx: number, dy: number, reach: number): Point {
  const distance = Math.hypot(dx, dy);
  if (distance < 0.5) return { x: 0, y: 0 };
  const strength = Math.min(1, distance / reach);
  return {
    x: round((dx / distance) * strength),
    y: round((dy / distance) * strength),
  };
}

/** How far a pupil may travel (in drawing units) and stay inside its eye. */
export function pupilTravel(face: FaceGeometry, wide: boolean): number {
  const r = wide ? face.eyes.rAlert : face.eyes.r;
  const p = wide ? face.eyes.pupilAlert : face.eyes.pupil;
  return round(r - p - 0.4);
}

/** A percentage string for `transformOrigin`, from drawing units. */
export function originOf(point: Point, box: { w: number; h: number }): string {
  return `${round((point.x / box.w) * 100)}% ${round((point.y / box.h) * 100)}%`;
}
