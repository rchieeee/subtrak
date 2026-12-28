import type { AppIconName } from '../components/ui/AppIcon';
import { PAYMENT_CONFIG, type PaymentConfig } from '../config/payments';
import type { EntitlementPlan, Entitlement, PaidPlan } from '../types/subscription';
import { ACCOUNTS_ON } from './backend';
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
  /** Last day of the current plan (inclusive); set on Plus and Pro. */
  validUntil?: string;
  /** Days after today the plan still works: 0 on its last day. */
  daysLeft?: number;
  /** Where Plus or Pro comes from: a license key, or the signed-in account. */
  source?: 'key' | 'account';
  /** Set when a plan ran out, so the app can say which and when. */
  ended?: { plan: PaidPlan; on: string };
}

interface Grant {
  plan: PaidPlan;
  validUntil: string;
  source: 'key' | 'account';
}

const RANK: Record<PaidPlan, number> = { plus: 1, pro: 2 };

/** Pro beats Plus; between two of the same plan, the one that lasts longer. */
function better(a: Grant | null, b: Grant | null): Grant | null {
  if (!a || !b) return a ?? b;
  if (RANK[a.plan] !== RANK[b.plan]) return RANK[a.plan] > RANK[b.plan] ? a : b;
  return a.validUntil >= b.validUntil ? a : b;
}

/**
 * The plan this device has today, from its license key and, when accounts
 * are on, the signed-in account's approved payments.
 *
 * The stored key is re-checked every time (signature, revocation, end date),
 * so a revoked key, an ended month or a hand-edited "pro" in storage all fall
 * back to Free. The check is cached because it runs on every render that
 * gates a feature. The account's plan counts only while accounts are on, so a
 * published build ignores one written into storage by hand.
 */
export function getPlanStatus(
  entitlement: Entitlement,
  today: string = getTodayLocalDateString(),
  config: KeyCheckConfig = PAYMENT_CONFIG,
  accountsOn: boolean = ACCOUNTS_ON
): PlanStatus {
  let fromKey: Grant | null = null;
  let keyEnded: PlanStatus['ended'];
  if (entitlement.license) {
    const result = checkCached(entitlement.license.key, config);
    if (result.ok) {
      if (today > result.validUntil) keyEnded = { plan: result.tier, on: result.validUntil };
      else fromKey = { plan: result.tier, validUntil: result.validUntil, source: 'key' };
    }
  }

  let fromAccount: Grant | null = null;
  let accountEnded: PlanStatus['ended'];
  const server = accountsOn ? entitlement.server : undefined;
  if (server?.grant) {
    if (today > server.grant.validUntil) {
      accountEnded = { plan: server.grant.plan, on: server.grant.validUntil };
    } else fromAccount = { ...server.grant, source: 'account' };
  } else if (server?.ended) accountEnded = server.ended;

  const best = better(fromKey, fromAccount);
  if (best) {
    return {
      plan: best.plan,
      validUntil: best.validUntil,
      daysLeft: getDaysUntil(best.validUntil, today),
      source: best.source,
    };
  }
  const ended =
    keyEnded && accountEnded ? (keyEnded.on >= accountEnded.on ? keyEnded : accountEnded) : keyEnded ?? accountEnded;
  return ended ? { plan: 'free', ended } : { plan: 'free' };
}

/** Plus and Pro track any number of subscriptions and export a spreadsheet. */
export function hasPlus(entitlement: Entitlement, today?: string): boolean {
  return getPlanStatus(entitlement, today).plan !== 'free';
}

/** Away mode and the year of renewals in your calendar. */
export function hasPro(entitlement: Entitlement, today?: string): boolean {
  return getPlanStatus(entitlement, today).plan === 'pro';
}

/** Someone who has pasted a key or paid through their account before is no longer a first-time buyer. */
export function isFirstPurchase(entitlement: Entitlement, accountsOn: boolean = ACCOUNTS_ON): boolean {
  return !entitlement.license && !(accountsOn && entitlement.server?.paidBefore);
}

export function getRemainingFreeSlots(
  activeCount: number,
  entitlement: Entitlement
): number {
  if (hasPlus(entitlement)) return Number.POSITIVE_INFINITY;
  return Math.max(0, FREE_ACTIVE_LIMIT - activeCount);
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
