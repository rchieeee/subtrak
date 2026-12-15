import type { AppIconName } from '../components/ui/AppIcon';
import { POLAR_CONFIG, type PolarEnvironment } from '../config/polar';
import type { Entitlement } from '../types/subscription';
import { isProOnSale } from './polar';

export const FREE_ACTIVE_LIMIT = 10;

export function isPro(
  entitlement: Entitlement,
  environment: PolarEnvironment = POLAR_CONFIG.environment
): boolean {
  if (entitlement.plan !== 'pro') return false;
  // A key from the Polar sandbox must never unlock the live app, and back.
  if (entitlement.license && entitlement.license.environment !== environment) return false;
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
export function getLimitReachedMessage(proOnSale: boolean): string {
  return proOnSale
    ? `The free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions. Get Pro to add more, or mark one you no longer pay for as cancelled.`
    : `The free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions, and Pro isn’t available yet. To add another, mark one you no longer pay for as cancelled.`;
}

export const LIMIT_REACHED_MESSAGE = getLimitReachedMessage(isProOnSale(POLAR_CONFIG));

export interface ProFeatureItem {
  id: string;
  title: string;
  description: string;
  icon: AppIconName;
}

/**
 * What buying Pro gives today. Only list things the app actually does once a
 * key is active; planned ideas never appear on the purchase sheet.
 */
export function getProIncluded(activationLimit: number): ProFeatureItem[] {
  return [
    {
      id: 'unlimited',
      title: `More than ${FREE_ACTIVE_LIMIT} subscriptions`,
      description: 'Track every plan you pay for, with no limit.',
      icon: 'infinite-outline',
    },
    {
      id: 'devices',
      title: activationLimit === 1 ? 'One device' : `Up to ${activationLimit} devices`,
      description:
        activationLimit === 1
          ? 'Move it to another device whenever you like.'
          : 'One payment covers your phone and your computer. You can move it later.',
      icon: 'apps-outline',
    },
  ];
}

/**
 * Planned Pro features, shown as a roadmap while Pro is not on sale. None of these exist yet, so the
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
