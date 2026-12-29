import type { CurrencyCode, Subscription } from '../types/subscription';
import type { RenewalNotificationPayload } from './notificationPlan';

export type NotificationPermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export interface NotificationSyncResult {
  scheduled: number;
  permission: NotificationPermissionState;
}

/**
 * Web fallback for local native notifications.
 *
 * Scheduled on-device local alerts run natively on Android (APK) and iOS via
 * `notifications.native.ts` (`expo-notifications`). On web/PWA, automatic push
 * alerts use `lib/webPush.ts` (when VAPID is configured) or `.ics` Calendar
 * reminders with clickable billing URLs.
 */
export async function configureNativeNotifications(): Promise<void> {
  // No-op on web.
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionState> {
  return 'unsupported';
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  return 'unsupported';
}

export async function syncScheduledNotifications(
  _subscriptions: readonly Subscription[],
  _homeCurrency: CurrencyCode,
  _enabled: boolean
): Promise<NotificationSyncResult> {
  return { scheduled: 0, permission: 'unsupported' };
}

export function attachNotificationResponseListener(
  _onOpenDetail: (subId: string) => void
): () => void {
  return () => {};
}

export type { RenewalNotificationPayload };
