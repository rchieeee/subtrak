/// <reference types="jest" />
import {
  GLANCES,
  MOOD_POSES,
  PEEK_FACE,
  SEATED_FACE,
  TAIL_PATHS,
  gazeToward,
  mirrorPath,
  originOf,
  pupilTravel,
  splitTail,
  type TailPose,
} from '../geometry';

const numbers = (d: string) => (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);

/** A point on a cubic Bézier at t, for checking the split against the original curve. */
function cubicAt(d: string, t: number) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = numbers(d);
  const u = 1 - t;
  const at = (a: number, b: number, c: number, e: number) =>
    u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * e;
  return { x: at(x0, x1, x2, x3), y: at(y0, y1, y2, y3) };
}

describe('mirrorPath', () => {
  it('flips x around the box width and keeps y', () => {
    expect(mirrorPath('M 10 20 L 30 40 Z', 100)).toBe('M 90 20 L 70 40 Z');
  });

  it('flips only the x of H and leaves V alone', () => {
    expect(mirrorPath('M 0 0 H 25 V 60 Z', 96)).toBe('M 96 0 H 71 V 60 Z');
  });

  it('treats every pair in a curve as x, y', () => {
    expect(mirrorPath('M 1 2 C 3 4 5 6 7 8', 10)).toBe('M 9 2 C 7 4 5 6 3 8');
  });

  it('is its own inverse, so both ears are the same shape', () => {
    const ear = SEATED_FACE.ears.left.outer;
    expect(numbers(mirrorPath(mirrorPath(ear, 96), 96))).toEqual(numbers(ear));
  });
});

describe('splitTail', () => {
  it.each(Object.keys(TAIL_PATHS) as TailPose[])('the %s tail halves meet on the original curve', (pose) => {
    const d = TAIL_PATHS[pose];
    const { base, tip, root, joint } = splitTail(d);
    const mid = cubicAt(d, 0.5);
    expect(joint.x).toBeCloseTo(mid.x, 2);
    expect(joint.y).toBeCloseTo(mid.y, 2);

    // The base starts at the root and ends at the joint; the tip picks up there
    // and ends where the original tail ended.
    const b = numbers(base);
    const t = numbers(tip);
    const original = numbers(d);
    expect([b[0], b[1]]).toEqual([root.x, root.y]);
    expect([b[6], b[7]]).toEqual([joint.x, joint.y]);
    expect([t[0], t[1]]).toEqual([joint.x, joint.y]);
    expect([t[6], t[7]]).toEqual([original[6], original[7]]);
  });

  it('keeps the curve smooth at the joint (tangents line up)', () => {
    const { base, tip } = splitTail(TAIL_PATHS.calm);
    const b = numbers(base);
    const t = numbers(tip);
    // Incoming direction (last control → joint) matches outgoing (joint → first control).
    const inX = b[6] - b[4];
    const inY = b[7] - b[5];
    const outX = t[2] - t[0];
    const outY = t[3] - t[1];
    expect(inX * outY - inY * outX).toBeCloseTo(0, 1);
    expect(inX * outX + inY * outY).toBeGreaterThan(0);
  });

  it('refuses a path that is not one cubic', () => {
    expect(() => splitTail('M 0 0 L 10 10')).toThrow('one cubic');
  });
});

describe('gazeToward', () => {
  it('looks straight ahead when the point is on his eyes', () => {
    expect(gazeToward(0, 0, 100)).toEqual({ x: 0, y: 0 });
  });

  it('looks fully to the side at or beyond reach', () => {
    expect(gazeToward(500, 0, 100)).toEqual({ x: 1, y: 0 });
    expect(gazeToward(-100, 0, 100)).toEqual({ x: -1, y: 0 });
  });

  it('looks part way for a near point, in the right direction', () => {
    const g = gazeToward(30, 40, 100);
    expect(g.x).toBeCloseTo(0.3, 3);
    expect(g.y).toBeCloseTo(0.4, 3);
  });

  it('never looks further than the edge of the eye', () => {
    const g = gazeToward(-300, 400, 50);
    expect(Math.hypot(g.x, g.y)).toBeCloseTo(1, 3);
  });
});

describe('pupilTravel', () => {
  it.each([
    ['seated', SEATED_FACE],
    ['peeking', PEEK_FACE],
  ] as const)('keeps the %s pupils inside the eye whites', (_name, face) => {
    for (const wide of [false, true]) {
      const r = wide ? face.eyes.rAlert : face.eyes.r;
      const p = wide ? face.eyes.pupilAlert : face.eyes.pupil;
      const travel = pupilTravel(face, wide);
      expect(travel).toBeGreaterThan(0);
      expect(travel + p).toBeLessThan(r);
    }
  });
});

describe('originOf', () => {
  it('turns a point in the drawing into a CSS transform origin', () => {
    expect(originOf({ x: 48, y: 84 }, { w: 96, h: 96 })).toBe('50% 87.5%');
    expect(originOf({ x: 0, y: 96 }, { w: 96, h: 96 })).toBe('0% 100%');
  });
});

describe('mood poses', () => {
  it('gives every mood a pose with sane timings', () => {
    for (const pose of Object.values(MOOD_POSES)) {
      expect(pose.breathMs).toBeGreaterThanOrEqual(1000);
      expect(pose.tailMs).toBeGreaterThanOrEqual(400);
      expect(pose.tailSwing[0]).toBeLessThan(pose.tailSwing[1]);
      expect(Math.abs(pose.tilt)).toBeLessThanOrEqual(12);
    }
  });

  it('wags fastest when celebrating and breathes slowest asleep', () => {
    const tails = Object.values(MOOD_POSES).map((p) => p.tailMs);
    const breaths = Object.values(MOOD_POSES).map((p) => p.breathMs);
    expect(MOOD_POSES.celebrate.tailMs).toBe(Math.min(...tails));
    expect(MOOD_POSES.chill.breathMs).toBe(Math.max(...breaths));
  });

  it('keeps idle glances inside the eye', () => {
    for (const g of GLANCES) expect(Math.hypot(g.x, g.y)).toBeLessThanOrEqual(1);
  });
});
