import { Platform } from 'react-native';

export type DeviceInstallState =
  | 'standalone'
  | 'native-prompt'
  | 'ios-safari'
  | 'ios-inapp'
  | 'desktop-manual'
  | 'native-app';

export function isWebRuntime(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';
}

export function isStandalonePwa(): boolean {
  if (!isWebRuntime()) return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return Boolean(nav.standalone || matchStandalone);
}

export function detectDeviceInstallState(hasDeferredPrompt: boolean): DeviceInstallState {
  if (Platform.OS !== 'web') return 'native-app';
  if (!isWebRuntime()) return 'desktop-manual';
  if (isStandalonePwa()) return 'standalone';
  if (hasDeferredPrompt) return 'native-prompt';

  const ua = window.navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && (window.navigator.maxTouchPoints ?? 0) > 1);

  if (isIos) {
    const isInAppBrowser = /FBAN|FBAV|Instagram|Line|TikTok|Bytedance|Twitter|MicroMessenger/i.test(
      ua
    );
    return isInAppBrowser ? 'ios-inapp' : 'ios-safari';
  }

  return 'desktop-manual';
}

export function getShareableAppUrl(): string {
  if (isWebRuntime() && window.location?.origin) {
    return `${window.location.origin}/app`;
  }
  return 'https://getsubtrak.vercel.app/app';
}
