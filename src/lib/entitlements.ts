import type { AppIconName } from '../components/ui/AppIcon';
import { PAYMENT_CONFIG, type PaymentConfig } from '../config/payments';
import type { EntitlementPlan, Entitlement, PaidPlan } from '../types/subscription';
import { checkLicenseKey, type LicenseCheck } from './license';
import { getDaysUntil, getTodayLocalDateString } from './money';
import { isAnyPlanOnSale } from './payments';

export const FREE_ACTIVE_LIMIT = 3;

type KeyCheckConfig = Pick<PaymentConfig, 'licensePublicKey' | 'revokedSerials'>;
const keyChecks = new Map<string, LicenseCheck>();

function checkCached(key: string, config: KeyCheckConfig): LicenseCheck {
  const cacheKey = `${config.licensePublicKey}|${config.revokedSerials.join(',')}|${key}`;
  let result = keyChecks.get(cacheKey);
  if (!result) {
    result = checkLicenseKey(key, config.licensePublicKey, config.revokedSerials);
    keyChecks.set(cacheKey, result);
  }
  return result;
}

export interface PlanStatus {
  plan: EntitlementPlan;
  /** Last day of the current key (inclusive); set on Plus and Pro. */
  validUntil?: string;
  /** Days after today the key still works: 0 on its last day. */
  daysLeft?: number;
  /** Set when a key ran out, so the app can say which and when. */
  ended?: { plan: PaidPlan; on: string };
}

/**
 * The plan this device has today. The stored key is re-checked every time
 * (signature, revocation, end date), so a revoked key, an ended month or a
 * hand-edited "pro" in storage all fall back to Free. The check is cached
 * because it runs on every render that gates a feature.
 */
export function getPlanStatus(
  entitlement: Entitlement,
  today: string = getTodayLocalDateString(),
  config: KeyCheckConfig = PAYMENT_CONFIG
): PlanStatus {
  const license = entitlement.license;
  if (!license) return { plan: 'free' };
  const result = checkCached(license.key, config);
  if (!result.ok) return { plan: 'free' };
  if (today > result.validUntil) {
    return { plan: 'free', ended: { plan: result.tier, on: result.validUntil } };
  }
  return {
    plan: result.tier,
    validUntil: result.validUntil,
    daysLeft: getDaysUntil(result.validUntil, today),
  };
}

/** Plus and Pro track any number of subscriptions and export a spreadsheet. */
export function hasPlus(entitlement: Entitlement, today?: string): boolean {
  return getPlanStatus(entitlement, today).plan !== 'free';
}

/** Away mode and the year of renewals in your calendar. */
export function hasPro(entitlement: Entitlement, today?: string): boolean {
  return getPlanStatus(entitlement, today).plan === 'pro';
}

/** Someone who has pasted a key before is no longer a first-time buyer. */
export function isFirstPurchase(entitlement: Entitlement): boolean {
  return !entitlement.license;
}

export function canAddActiveSubscription(
  activeCount: number,
  entitlement: Entitlement
): boolean {
  if (hasPlus(entitlement)) return true;
  return activeCount < FREE_ACTIVE_LIMIT;
}

/** Shown when the free limit blocks adding a plan. Says what the person can do today. */
export function getLimitReachedMessage(onSale: boolean): string {
  return onSale
    ? `The free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions. Plus tracks as many as you like, or you can mark one you no longer pay for as cancelled.`
    : `The free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions, and Plus isn’t available yet. To add another, mark one you no longer pay for as cancelled.`;
}

export const LIMIT_REACHED_MESSAGE = getLimitReachedMessage(isAnyPlanOnSale(PAYMENT_CONFIG));

export interface PlanFeature {
  title: string;
  icon: AppIconName;
}

/**
 * What each plan does today. Only list what is built: the sheet and the
 * landing page sell exactly this. Pro includes everything in Plus.
 */
export const PLAN_FEATURES: Record<EntitlementPlan, PlanFeature[]> = {
  free: [
    { title: `Up to ${FREE_ACTIVE_LIMIT} subscriptions`, icon: 'layers-outline' },
    { title: 'Calendar, trial warnings and cancel steps', icon: 'calendar-outline' },
    { title: 'Backups you keep', icon: 'download-outline' },
  ],
  plus: [
    { title: 'As many subscriptions as you like', icon: 'infinite-outline' },
    { title: 'Export to a spreadsheet', icon: 'table-outline' },
  ],
  pro: [
    { title: 'Away mode: what renews while you’re gone', icon: 'airplane-outline' },
    { title: 'A year of renewals in your calendar, two reminders each', icon: 'calendar-clear-outline' },
  ],
};

/** One line per plan for the plan picker. */
export const PLAN_SUMMARY: Record<PaidPlan, string> = {
  plus: 'As many subscriptions as you like, and spreadsheet export.',
  pro: 'Everything in Plus, with Away mode and a year of renewals in your calendar.',
};
