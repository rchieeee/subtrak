/// <reference types="jest" />
import {
  projectMomentum,
  releaseVelocity,
  rubberband,
  sheetDragOffset,
  shouldDismissSheet,
} from '../sheetPhysics';

describe('projectMomentum', () => {
  it('carries a throw about half a second further at the default rate', () => {
    expect(projectMomentum(1000)).toBeCloseTo(499, 0);
    expect(projectMomentum(-1000)).toBeCloseTo(-499, 0);
  });

  it('goes nowhere without velocity', () => {
    expect(projectMomentum(0)).toBe(0);
  });

  it('carries less with a snappier deceleration', () => {
    expect(Math.abs(projectMomentum(1000, 0.99))).toBeLessThan(Math.abs(projectMomentum(1000)));
  });
});

describe('rubberband', () => {
  it('always gives less than the overshoot, and keeps its direction', () => {
    for (const overshoot of [5, 40, 200, 2000]) {
      const r = rubberband(overshoot, 500);
      expect(r).toBeGreaterThan(0);
      expect(r).toBeLessThan(overshoot);
      expect(rubberband(-overshoot, 500)).toBeCloseTo(-r, 6);
    }
  });

  it('resists more the further you pull', () => {
    const near = rubberband(20, 500) / 20;
    const far = rubberband(400, 500) / 400;
    expect(far).toBeLessThan(near);
  });

  it('never passes the dimension times the constant', () => {
    expect(rubberband(1e9, 500)).toBeLessThan(500);
  });

  it('is zero for no overshoot or no size', () => {
    expect(rubberband(0, 500)).toBe(0);
    expect(rubberband(50, 0)).toBe(0);
  });
});

describe('sheetDragOffset', () => {
  it('follows the finger 1:1 going down', () => {
    expect(sheetDragOffset(0, 600)).toBe(0);
    expect(sheetDragOffset(137, 600)).toBe(137);
  });

  it('resists going up past fully open', () => {
    const up = sheetDragOffset(-120, 600);
    expect(up).toBeLessThan(0);
    expect(up).toBeGreaterThan(-120);
  });
});

describe('shouldDismissSheet', () => {
  it('closes when dragged past halfway and let go gently', () => {
    expect(shouldDismissSheet(320, 0, 600)).toBe(true);
  });

  it('stays open when let go before halfway with no throw', () => {
    expect(shouldDismissSheet(200, 0, 600)).toBe(false);
  });

  it('closes on a quick flick down from near the top', () => {
    expect(shouldDismissSheet(40, 900, 600)).toBe(true);
  });

  it('stays open when flicked back up from far down', () => {
    expect(shouldDismissSheet(420, -900, 600)).toBe(false);
  });

  it('never closes before the sheet has a size', () => {
    expect(shouldDismissSheet(400, 2000, 0)).toBe(false);
  });
});

describe('releaseVelocity', () => {
  it('measures the speed of the last moves in px/s', () => {
    const samples = [
      { y: 100, t: 1000 },
      { y: 110, t: 1020 },
      { y: 130, t: 1040 },
      { y: 160, t: 1060 },
    ];
    expect(releaseVelocity(samples, 1060)).toBeCloseTo(1000, 6);
  });

  it('is negative for an upward flick', () => {
    expect(releaseVelocity([{ y: 300, t: 0 }, { y: 250, t: 50 }], 50)).toBeCloseTo(-1000, 6);
  });

  it('has no throw if the finger rested before lifting', () => {
    const samples = [
      { y: 100, t: 1000 },
      { y: 200, t: 1040 },
    ];
    expect(releaseVelocity(samples, 1400)).toBe(0);
  });

  it('ignores moves older than the window', () => {
    const samples = [
      { y: 0, t: 0 },
      { y: 500, t: 900 },
      { y: 510, t: 950 },
      { y: 520, t: 1000 },
    ];
    expect(releaseVelocity(samples, 1000)).toBeCloseTo(200, 6);
  });

  it('is zero with fewer than two samples', () => {
    expect(releaseVelocity([], 0)).toBe(0);
    expect(releaseVelocity([{ y: 10, t: 0 }], 0)).toBe(0);
  });
});
