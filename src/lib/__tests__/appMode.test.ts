/// <reference types="jest" />
import {
  detectInstallPlatform,
  getInstallPromptCopy,
  isBrowserDemoMode,
} from '../appMode';

describe('appMode', () => {
  it('detects Android, iOS, and Desktop platforms cleanly', () => {
    expect(detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5, 'web')).toBe('android');
    expect(detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, 'web')).toBe('ios');
    expect(detectInstallPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0, 'web')).toBe('desktop');
    expect(detectInstallPlatform('', 0, 'android')).toBe('android');
    expect(detectInstallPlatform('', 0, 'ios')).toBe('ios');
  });

  it('enables browser demo mode only in non-standalone web tabs without bypass', () => {
    expect(isBrowserDemoMode({ platformOs: 'android', standalone: false, previewBypass: false })).toBe(false);
    expect(isBrowserDemoMode({ platformOs: 'ios', standalone: false, previewBypass: false })).toBe(false);
    expect(isBrowserDemoMode({ platformOs: 'web', standalone: true, previewBypass: false })).toBe(false);
    expect(isBrowserDemoMode({ platformOs: 'web', standalone: false, previewBypass: true })).toBe(false);
    expect(isBrowserDemoMode({ platformOs: 'web', standalone: false, previewBypass: false })).toBe(true);
  });

  it('formats honest contextual install copy for saving and tracking', () => {
    const saveCopy = getInstallPromptCopy({ serviceName: 'Netflix', leadDays: 2 });
    expect(saveCopy.title).toBe('Install Subtrak to save');
    expect(saveCopy.subtitle).toContain('Netflix');
    expect(saveCopy.subtitle).toContain('2 days');
    expect(saveCopy.subtitle).toContain('direct link to cancel');

    const countCopy = getInstallPromptCopy({ count: 3 });
    expect(countCopy.title).toBe('Install Subtrak to track these');
    expect(countCopy.subtitle).toContain('3 subscriptions');

    const defaultCopy = getInstallPromptCopy();
    expect(defaultCopy.title).toBe('Install Subtrak');
  });
});
