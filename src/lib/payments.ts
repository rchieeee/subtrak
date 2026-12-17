import type { LaunchOffer, PaymentConfig } from '../config/payments';
import type { PaidPlan } from '../types/subscription';
import { ACCOUNTS_ON } from './backend';
import type { PriceQuote } from './backend/types';
import { getDaysUntil, isValidDateString } from './money';
import { formatPeso, getOfferPrice } from './pricing';

export { formatPeso, getOfferPrice };

export const PAID_PLANS: readonly PaidPlan[] = ['plus', 'pro'];

export const PLAN_NAMES: Record<PaidPlan, string> = { plus: 'Plus', pro: 'Pro' };

/**
 * A plan can be bought once its price and the public key are set, and buyers
 * have a way to report their payment: a receipt link, or (while accounts are
 * on) the reference-number form in their account.
 */
export function isPlanOnSale(
  config: PaymentConfig,
  plan: PaidPlan,
  accountsOn: boolean = ACCOUNTS_ON
): boolean {
  return (
    config.monthlyPrice[plan] > 0 &&
    (config.receiptUrl.trim().length > 0 || accountsOn) &&
    config.licensePublicKey.trim().length > 0
  );
}

export function isAnyPlanOnSale(config: PaymentConfig, accountsOn: boolean = ACCOUNTS_ON): boolean {
  return PAID_PLANS.some((plan) => isPlanOnSale(config, plan, accountsOn));
}

/** Keys can be checked whenever the app ships a public key, on sale or not. */
export function canEnterLicenseKey(config: PaymentConfig): boolean {
  return config.licensePublicKey.trim().length > 0;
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

/**
 * The price a buyer sees and pays. Signed in, the server's quote wins, because
 * the payment is checked against it: the amount on screen and the amount the
 * owner looks for in GCash must be the same. Null: the server isn't selling
 * that plan right now, so nobody should pay for it.
 */
export function getBuyerPrice(
  config: PaymentConfig,
  plan: PaidPlan,
  today: string,
  firstPurchase: boolean,
  serverPrices: Record<PaidPlan, PriceQuote | null> | null | undefined
): PlanPrice | null {
  if (!serverPrices) return getPlanPrice(config, plan, today, firstPurchase);
  const quote = serverPrices[plan];
  return quote ? { monthly: quote.monthly, firstMonth: quote.firstMonth ? quote.amount : null } : null;
}

/** What to pay now. */
export function getAmountDue(price: PlanPrice): number {
  return price.firstMonth ?? price.monthly;
}
