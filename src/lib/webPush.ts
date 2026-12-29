import { Platform } from 'react-native';
import { BACKEND_CONFIG } from '../config/backend';
import { isWebPushConfigured, WEB_PUSH_CONFIG } from '../config/notifications';
import type { CurrencyCode, Subscription } from '../types/subscription';
import { buildRenewalNotificationPayloads } from './notificationPlan';
import { detectDeviceInstallState, isStandalonePwa, isWebRuntime } from './pwa';

export type WebPushStatus =
  | 'ready'
  | 'subscribed'
  | 'needs-install-ios'
  | 'unconfigured'
  | 'denied'
  | 'unsupported';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

/**
 * Checks honestly whether Web Push can run in this browser right now.
 * iOS Safari requires the app to be installed to the Home Screen first.
 */
export async function getWebPushStatus(): Promise<WebPushStatus> {
  if (Platform.OS !== 'web' || !isWebRuntime()) return 'unsupported';
  const device = detectDeviceInstallState(false);
  if ((device === 'ios-safari' || device === 'ios-inapp') && !isStandalonePwa()) {
    return 'needs-install-ios';
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'unsupported';
  }
  if (!isWebPushConfigured()) return 'unconfigured';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    return existing ? 'subscribed' : 'ready';
  } catch {
    return 'unsupported';
  }
}

async function callSupabasePushRpc(
  accessToken: string,
  fn: string,
  body: Record<string, unknown>
): Promise<boolean> {
  const base = BACKEND_CONFIG.supabase.url.trim().replace(/\/+$/, '');
  const key = BACKEND_CONFIG.supabase.publishableKey.trim();
  if (!base || !key) return false;
  try {
    const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Subscribes this installed PWA to Web Push and syncs scheduled renewal alerts
 * (with direct billing URLs) to Supabase when signed in. Never fakes success.
 */
export async function enableWebPush(
  accessToken: string | null,
  subscriptions: readonly Subscription[],
  homeCurrency: CurrencyCode
): Promise<{ ok: boolean; reason?: string }> {
  const status = await getWebPushStatus();
  if (status === 'needs-install-ios') {
    return { ok: false, reason: 'Add Subtrak to your iPhone Home Screen in Safari first.' };
  }
  if (status === 'unconfigured') {
    return { ok: false, reason: 'Web push isn’t enabled on this server yet.' };
  }
  if (status === 'denied') {
    return { ok: false, reason: 'Notifications are blocked in your browser settings.' };
  }
  if (status === 'unsupported') {
    return { ok: false, reason: 'This browser doesn’t support push notifications.' };
  }
  if (!accessToken) {
    return { ok: false, reason: 'Sign in under Settings → Account to receive web push alerts.' };
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    return { ok: false, reason: 'Notification permission was not granted.' };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(WEB_PUSH_CONFIG.vapidPublicKey.trim()),
      });
    }
    const json = sub.toJSON();
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!endpoint || !p256dh || !auth) {
      return { ok: false, reason: 'Could not read push subscription keys.' };
    }

    const saved = await callSupabasePushRpc(accessToken, 'upsert_push_subscription', {
      p_endpoint: endpoint,
      p_p256dh: p256dh,
      p_auth: auth,
    });
    if (!saved) {
      return { ok: false, reason: 'Could not register push alerts with Supabase yet.' };
    }

    const payloads = buildRenewalNotificationPayloads(subscriptions, homeCurrency).map((item) => ({
      sub_id: item.subId,
      service_name: item.serviceName,
      title: item.title,
      body: item.body,
      cancel_url: item.cancelUrl,
      fire_at: item.fireAt.toISOString(),
    }));
    await callSupabasePushRpc(accessToken, 'sync_push_alerts', { p_alerts: payloads });
    return { ok: true };
  } catch {
    return { ok: false, reason: 'Could not turn on web push notifications.' };
  }
}

export async function disableWebPush(accessToken: string | null): Promise<void> {
  if (Platform.OS !== 'web' || !isWebRuntime() || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    if (accessToken && endpoint) {
      await callSupabasePushRpc(accessToken, 'delete_push_subscription', { p_endpoint: endpoint });
    }
  } catch {
    // Best-effort cleanup.
  }
}
