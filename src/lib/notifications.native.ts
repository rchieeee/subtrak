import {
  addNotificationResponseReceivedListener,
  AndroidImportance,
  cancelAllScheduledNotificationsAsync,
  clearLastNotificationResponse,
  getLastNotificationResponse,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationCategoryAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  type NotificationResponse,
  type PermissionStatus,
} from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import type { CurrencyCode, Subscription } from '../types/subscription';
import {
  ACTION_OPEN_BILLING,
  ACTION_VIEW_SUB,
  buildRenewalNotificationPayloads,
  CATEGORY_BASIC,
  CATEGORY_WITH_BILLING,
  RENEWAL_CHANNEL_ID,
  sanitizeBillingUrl,
  type RenewalNotificationPayload,
} from './notificationPlan';

export type NotificationPermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export interface NotificationSyncResult {
  scheduled: number;
  permission: NotificationPermissionState;
}

let configured = false;

function mapStatus(status: PermissionStatus): NotificationPermissionState {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  return 'undetermined';
}

/**
 * Configures Android channel, foreground presentation, and interactive actions
 * ("Open billing page" + "Review in Subtrak") once per native launch.
 */
export async function configureNativeNotifications(): Promise<void> {
  if (configured) return;
  configured = true;

  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await setNotificationChannelAsync(RENEWAL_CHANNEL_ID, {
      name: 'Renewal & trial alerts',
      description: 'Reminders before subscriptions bill or free trials end, with a direct link to cancel.',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#248A3D',
      sound: 'default',
    }).catch(() => undefined);
  }

  await Promise.all([
    setNotificationCategoryAsync(CATEGORY_WITH_BILLING, [
      {
        identifier: ACTION_OPEN_BILLING,
        buttonTitle: 'Open billing page',
        options: { opensAppToForeground: true },
      },
      {
        identifier: ACTION_VIEW_SUB,
        buttonTitle: 'Review in Subtrak',
        options: { opensAppToForeground: true },
      },
    ]).catch(() => undefined),
    setNotificationCategoryAsync(CATEGORY_BASIC, [
      {
        identifier: ACTION_VIEW_SUB,
        buttonTitle: 'Review in Subtrak',
        options: { opensAppToForeground: true },
      },
    ]).catch(() => undefined),
  ]);
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionState> {
  try {
    const res = await getPermissionsAsync();
    return mapStatus(res.status);
  } catch {
    return 'unsupported';
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  await configureNativeNotifications();
  try {
    const res = await requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: false,
        allowSound: true,
      },
    });
    return mapStatus(res.status);
  } catch {
    return 'unsupported';
  }
}

/**
 * Replaces all scheduled Subtrak renewal alerts on this device with the latest
 * schedule for active subscriptions. Never claims success when permission isn't granted.
 */
export async function syncScheduledNotifications(
  subscriptions: readonly Subscription[],
  homeCurrency: CurrencyCode,
  enabled: boolean
): Promise<NotificationSyncResult> {
  await configureNativeNotifications();
  const permission = await getNotificationPermissionStatus();

  await cancelAllScheduledNotificationsAsync().catch(() => undefined);
  if (!enabled || permission !== 'granted') {
    return { scheduled: 0, permission };
  }

  const payloads = buildRenewalNotificationPayloads(subscriptions, homeCurrency);
  // Keep within OS pending-notification caps (iOS caps at 64 local notifications).
  const capped = payloads.slice(0, 60);

  let scheduled = 0;
  for (const item of capped) {
    try {
      await scheduleNotificationAsync({
        identifier: item.id,
        content: {
          title: item.title,
          body: item.body,
          sound: true,
          color: '#248A3D',
          categoryIdentifier: item.categoryIdentifier,
          data: {
            subId: item.subId,
            cancelUrl: item.cancelUrl,
            effectiveDate: item.effectiveDate,
            isTrialEnd: item.isTrialEnd,
          },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: item.fireAt,
          channelId: Platform.OS === 'android' ? RENEWAL_CHANNEL_ID : undefined,
        },
      });
      scheduled += 1;
    } catch {
      // Ignore individual trigger failures (e.g., clock raced past fireAt).
    }
  }

  return { scheduled, permission };
}

function handleResponse(
  response: NotificationResponse | null,
  onOpenDetail: (subId: string) => void
): void {
  if (!response) return;
  const rawData = response.notification.request.content.data as Record<string, unknown> | undefined;
  const subId = typeof rawData?.subId === 'string' ? rawData.subId : null;
  const cancelUrl = sanitizeBillingUrl(
    typeof rawData?.cancelUrl === 'string' ? rawData.cancelUrl : null
  );

  if (response.actionIdentifier === ACTION_OPEN_BILLING && cancelUrl) {
    void Linking.openURL(cancelUrl);
    return;
  }

  if (subId) {
    onOpenDetail(subId);
  }
}

/**
 * Handles tapping a renewal alert (both when the app is running and when launched
 * cold from a notification): "Open billing page" jumps straight to the official
 * cancel URL; tapping the notification body opens the subscription's Detail screen.
 */
export function attachNotificationResponseListener(
  onOpenDetail: (subId: string) => void
): () => void {
  const last = getLastNotificationResponse();
  if (last) {
    handleResponse(last, onOpenDetail);
    clearLastNotificationResponse();
  }

  const sub = addNotificationResponseReceivedListener((response) => {
    handleResponse(response, onOpenDetail);
  });

  return () => {
    sub.remove();
  };
}

export type { RenewalNotificationPayload };
