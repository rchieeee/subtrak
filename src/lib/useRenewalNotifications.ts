import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import {
  attachNotificationResponseListener,
  configureNativeNotifications,
  syncScheduledNotifications,
} from './notifications';

/**
 * Mounted once in `src/app/app/_layout.tsx`.
 *
 * - On native Android/iOS builds: configures notification actions ("Open billing
 *   page" + "Review in Subtrak"), handles notification taps (cold start & warm),
 *   and keeps local device reminders synced whenever subscriptions change.
 * - On web: clean no-op (Web Push runs through `public/sw.js` + `lib/webPush.ts`).
 */
export function useRenewalNotifications(): void {
  const hydrated = useSubscriptionStore((s) => s.hasHydrated);
  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const notificationsEnabled = useSubscriptionStore((s) => s.notificationsEnabled);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    void configureNativeNotifications();
    return attachNotificationResponseListener((subId) => {
      router.push(`/app/detail?id=${encodeURIComponent(subId)}`);
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || !hydrated) return undefined;
    const timer = setTimeout(() => {
      void syncScheduledNotifications(subscriptions, homeCurrency, notificationsEnabled);
    }, 350);
    return () => clearTimeout(timer);
  }, [hydrated, subscriptions, homeCurrency, notificationsEnabled]);
}
