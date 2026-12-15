import type { AppIconName } from '../components/ui/AppIcon';
import { PAYMENT_CONFIG, type PaymentConfig } from '../config/payments';
import type { Entitlement } from '../types/subscription';
import { checkLicenseKey } from './license';
import { isProOnSale } from './payments';

export const FREE_ACTIVE_LIMIT = 10;

type KeyCheckConfig = Pick<PaymentConfig, 'licensePublicKey' | 'revokedSerials'>;
const keyChecks = new Map<string, boolean>();

/**
 * Pro needs a stored license key that still passes its signature check, so a
 * revoked key (or a hand-edited "pro" in storage) stops working. Results are
 * cached because this runs on every render that gates a feature.
 */
export function isPro(entitlement: Entitlement, config: KeyCheckConfig = PAYMENT_CONFIG): boolean {
  if (entitlement.plan !== 'pro' || !entitlement.license) return false;
  if (entitlement.expiresAt && new Date(entitlement.expiresAt).getTime() <= Date.now()) return false;
  const cacheKey = `${config.licensePublicKey}|${config.revokedSerials.join(',')}|${entitlement.license.key}`;
  let ok = keyChecks.get(cacheKey);
  if (ok === undefined) {
    ok = checkLicenseKey(entitlement.license.key, config.licensePublicKey, config.revokedSerials).ok;
    keyChecks.set(cacheKey, ok);
  }
  return ok;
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

export const LIMIT_REACHED_MESSAGE = getLimitReachedMessage(isProOnSale(PAYMENT_CONFIG));

export interface ProFeatureItem {
  id: string;
  title: string;
  description: string;
  icon: AppIconName;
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
