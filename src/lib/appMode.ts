export type InstallPlatform = 'android' | 'ios' | 'desktop';

export interface InstallPromptReason {
  title?: string;
  subtitle?: string;
  preferredPlatform?: InstallPlatform;
}

/**
 * Expo's Babel preset fills in `process.env.EXPO_OS` ('ios' | 'android' | 'web')
 * at build time; reading it instead of `Platform` keeps this file loadable in
 * plain Node / Jest without importing `react-native`.
 */
function runtimeOs(): string {
  return process.env.EXPO_OS ?? 'web';
}

function isBrowserEnv(): boolean {
  return typeof window !== 'undefined' && typeof navigator !== 'undefined';
}

function isStandaloneDisplay(): boolean {
  if (!isBrowserEnv()) return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return Boolean(nav.standalone || matchStandalone);
}

/**
 * Picks the best default tab in the Multi-Platform Install Sheet based on the
 * visitor's device, while still letting them switch freely between Android,
 * iPhone/iPad, and Desktop.
 */
export function detectInstallPlatform(
  userAgent?: string,
  maxTouchPoints?: number,
  platformOs: string = runtimeOs()
): InstallPlatform {
  if (platformOs === 'android') return 'android';
  if (platformOs === 'ios') return 'ios';

  const ua = userAgent ?? (isBrowserEnv() ? window.navigator.userAgent || '' : '');
  const touches =
    maxTouchPoints ?? (isBrowserEnv() ? window.navigator.maxTouchPoints ?? 0 : 0);
  const navPlatform = isBrowserEnv() ? window.navigator.platform || '' : '';

  if (/Android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua) || (navPlatform === 'MacIntel' && touches > 1)) {
    return 'ios';
  }
  return 'desktop';
}

function readPreviewBypass(): boolean {
  if (!isBrowserEnv()) return false;
  const win = window as Window & { __SUBTRAK_STANDALONE__?: boolean };
  if (win.__SUBTRAK_STANDALONE__ === true) return true;
  try {
    return window.localStorage?.getItem('subtrak-preview-bypass') === '1';
  } catch {
    return false;
  }
}

/**
 * True when Subtrak is running in a regular browser tab (not installed as a
 * standalone PWA and not a native Android/iOS build).
 *
 * In Browser Demo Mode visitors can explore Subtrak with sample subscriptions,
 * while saving real subscriptions prompts them to install the app so renewal
 * notifications reach their device reliably.
 */
export function isBrowserDemoMode(opts?: {
  platformOs?: string;
  standalone?: boolean;
  previewBypass?: boolean;
}): boolean {
  const os = opts?.platformOs ?? runtimeOs();
  if (os !== 'web') return false;
  const standalone = opts?.standalone ?? isStandaloneDisplay();
  if (standalone) return false;
  const bypass = opts?.previewBypass ?? readPreviewBypass();
  if (bypass) return false;
  return true;
}

export function getInstallPromptCopy(context: {
  serviceName?: string;
  leadDays?: number;
  count?: number;
} = {}): InstallPromptReason {
  if (context.serviceName) {
    const days =
      typeof context.leadDays === 'number' && Number.isFinite(context.leadDays)
        ? Math.max(1, Math.round(context.leadDays))
        : 3;
    const dayWord = days === 1 ? '1 day' : `${days} days`;
    return {
      title: 'Install Subtrak to save',
      subtitle: `Save ${context.serviceName} in the installed app so Subtrak alerts you ${dayWord} before it bills — with a direct link to cancel.`,
    };
  }
  if (typeof context.count === 'number' && context.count > 0) {
    const planWord = context.count === 1 ? 'subscription' : 'subscriptions';
    return {
      title: 'Install Subtrak to track these',
      subtitle: `Install on your phone to save your ${context.count} ${planWord} and get notified before each renewal.`,
    };
  }
  return {
    title: 'Install Subtrak',
    subtitle:
      'Choose your device to save subscriptions and get renewal alerts with direct cancel links.',
  };
}
