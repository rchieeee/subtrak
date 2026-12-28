/// <reference types="jest" />
import { isAppForeground } from '../lifecycle';

describe('isAppForeground (Trak background pause)', () => {
  it('pauses on web only when visibilityState is hidden', () => {
    expect(isAppForeground('web', 'visible')).toBe(true);
    expect(isAppForeground('web', undefined)).toBe(true);
    expect(isAppForeground('web', 'prerender')).toBe(true);
    expect(isAppForeground('web', 'hidden')).toBe(false);
  });

  it('pauses on native when AppState is not active', () => {
    expect(isAppForeground('ios', undefined, 'active')).toBe(true);
    expect(isAppForeground('android', undefined, 'active')).toBe(true);
    expect(isAppForeground('ios', undefined, undefined)).toBe(true);
    expect(isAppForeground('ios', undefined, 'background')).toBe(false);
    expect(isAppForeground('ios', undefined, 'inactive')).toBe(false);
    expect(isAppForeground('android', undefined, 'background')).toBe(false);
  });
});
