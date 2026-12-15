import type { AppIconName } from '../components/ui/AppIcon';
import type { Entitlement } from '../types/subscription';

export const FREE_ACTIVE_LIMIT = 10;

export function isPro(entitlement: Entitlement): boolean {
  if (entitlement.plan !== 'pro') return false;
  if (!entitlement.expiresAt) return true;
  return new Date(entitlement.expiresAt).getTime() > Date.now();
}

export function canAddActiveSubscription(
  activeCount: number,
  entitlement: Entitlement
): boolean {
  if (isPro(entitlement)) return true;
  return activeCount < FREE_ACTIVE_LIMIT;
}

/** Shown when the free limit blocks adding a plan. Says what the person can do today. */
export const LIMIT_REACHED_MESSAGE = `The free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions, and Pro isn’t available yet. To add another, mark one you no longer pay for as cancelled.`;

export interface ProFeatureItem {
  id: string;
  title: string;
  description: string;
  icon: AppIconName;
}

/**
 * Planned Pro features, shown as a roadmap. None of these exist yet, so the
 * UI must label them as planned. Do not list anything the free app already does.
 */
export const PRO_FEATURES: ProFeatureItem[] = [
  {
    id: 'unlimited',
    title: `More than ${FREE_ACTIVE_LIMIT} subscriptions`,
    description: 'Track every plan you pay for, with no limit.',
    icon: 'infinite-outline',
  },
  {
    id: 'multi-alerts',
    title: 'More reminders',
    description: 'Several reminders per plan, such as a week before and the morning of.',
    icon: 'notifications-outline',
  },
  {
    id: 'sync',
    title: 'Sync across devices',
    description: 'The same list on your phone and your computer.',
    icon: 'cloud-done-outline',
  },
  {
    id: 'family',
    title: 'Shared plans',
    description: 'Split a family plan and see who owes what.',
    icon: 'people-outline',
  },
];
