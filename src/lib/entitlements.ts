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

export interface ProFeatureItem {
  id: string;
  title: string;
  description: string;
  icon: AppIconName;
}

export const PRO_FEATURES: ProFeatureItem[] = [
  {
    id: 'unlimited',
    title: 'Unlimited subscriptions',
    description: 'Track every streaming, AI, work, and utility bill with zero limits.',
    icon: 'infinite-outline',
  },
  {
    id: 'multi-alerts',
    title: 'Multiple & custom alerts',
    description: 'Get reminded 7 days, 3 days, and morning-of via push + email.',
    icon: 'notifications-outline',
  },
  {
    id: 'insights',
    title: 'Smart Insights & Worth-It Score',
    description: 'Spot annual-plan savings, duplicate tools, and unused apps.',
    icon: 'sparkles-outline',
  },
  {
    id: 'price-hikes',
    title: 'Price-hike alerts & history',
    description: 'Catch quiet subscription price increases the moment they happen.',
    icon: 'trending-up-outline',
  },
  {
    id: 'family',
    title: 'Family & Split tracking',
    description: 'Share plans with partners or roommates and see who owes what.',
    icon: 'people-outline',
  },
  {
    id: 'export',
    title: 'CSV / PDF export & Cloud Sync',
    description: 'Sync across devices and export clean expense reports anytime.',
    icon: 'cloud-done-outline',
  },
];
