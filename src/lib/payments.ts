import type { LaunchOffer, PaymentConfig } from '../config/payments';
import type { PaidPlan } from '../types/subscription';
import { getDaysUntil, isValidDateString } from './money';

export const PAID_PLANS: readonly PaidPlan[] = ['plus', 'pro'];

export const PLAN_NAMES: Record<PaidPlan, string> = { plus: 'Plus', pro: 'Pro' };

/** A plan can be bought once its price, a receipt channel and the public key are set. */
export function isPlanOnSale(config: PaymentConfig, plan: PaidPlan): boolean {
  return (
    config.monthlyPrice[plan] > 0 &&
    config.receiptUrl.trim().length > 0 &&
    config.licensePublicKey.trim().length > 0
  );
}

export function isAnyPlanOnSale(config: PaymentConfig): boolean {
  return PAID_PLANS.some((plan) => isPlanOnSale(config, plan));
}

/** Keys can be checked whenever the app ships a public key, on sale or not. */
export function canEnterLicenseKey(config: PaymentConfig): boolean {
  return config.licensePublicKey.trim().length > 0;
}

/** "₱49". Prices are whole pesos. */
export function formatPeso(amount: number): string {
  return `₱${Math.round(amount).toLocaleString('en-US')}`;
}

export interface LaunchOfferState {
  percentOff: number;
  /** Last day of the offer, YYYY-MM-DD. */
  endsOn: string;
  /** 0 on the last day. */
  daysLeft: number;
  permitNumber: string;
}

/**
 * The launch offer, only while it is really running: real start and end
 * dates, today inside them, a sane percentage. The same dates for everyone,
 * so the countdown never resets per visitor.
 */
export function getLaunchOffer(
  offer: LaunchOffer,
  today: string
): LaunchOfferState | null {
  const { percentOff, startsOn, endsOn } = offer;
  if (!isValidDateString(startsOn) || !isValidDateString(endsOn)) return null;
  if (!(percentOff >= 1 && percentOff <= 90)) return null;
  if (startsOn > endsOn || today < startsOn || today > endsOn) return null;
  return {
    percentOff: Math.round(percentOff),
    endsOn,
    daysLeft: getDaysUntil(endsOn, today),
    permitNumber: offer.permitNumber.trim(),
  };
}

/** 40% off ₱49 is ₱29.40; buyers see and pay ₱29. */
export function getOfferPrice(monthly: number, percentOff: number): number {
  return Math.round((monthly * (100 - percentOff)) / 100);
}

export interface PlanPrice {
  monthly: number;
  /** The first month's price while the launch offer runs, else null. */
  firstMonth: number | null;
}

/**
 * What one plan costs this person today. The launch offer applies to a
 * first purchase only: someone who has had a key before pays the monthly price.
 */
export function getPlanPrice(
  config: PaymentConfig,
  plan: PaidPlan,
  today: string,
  firstPurchase: boolean
): PlanPrice {
  const monthly = config.monthlyPrice[plan];
  const offer = firstPurchase ? getLaunchOffer(config.launchOffer, today) : null;
  return { monthly, firstMonth: offer ? getOfferPrice(monthly, offer.percentOff) : null };
}

/** The price as one plain sentence: the App Store's own wording for an intro offer. */
export function describePlanPrice(price: PlanPrice): string {
  return price.firstMonth !== null
    ? `${formatPeso(price.firstMonth)} for the first month, then ${formatPeso(price.monthly)} a month`
    : `${formatPeso(price.monthly)} a month`;
}

/** What to pay now. */
export function getAmountDue(price: PlanPrice): number {
  return price.firstMonth ?? price.monthly;
}
