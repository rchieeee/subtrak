import type { CurrencyCode, Subscription } from '../types/subscription';
import {
  addDaysToDateString,
  convertCurrency,
  formatCurrency,
  formatFriendlyDate,
  getEffectiveChargeDate,
  getTodayLocalDateString,
  isTrialEndOccurrence,
  parseLocalDate,
} from './money';

export const RENEWAL_CHANNEL_ID = 'subtrak-renewals';
export const CATEGORY_WITH_BILLING = 'subtrak-alert-with-billing';
export const CATEGORY_BASIC = 'subtrak-alert-basic';
export const ACTION_OPEN_BILLING = 'open-billing';
export const ACTION_VIEW_SUB = 'view-sub';

export interface RenewalNotificationPayload {
  id: string;
  subId: string;
  serviceName: string;
  title: string;
  body: string;
  /** Local wall-clock timestamp when the alert should fire. */
  fireAt: Date;
  /** Effective renewal or free-trial end date (YYYY-MM-DD). */
  effectiveDate: string;
  /** Day the reminder fires (YYYY-MM-DD). */
  remindOnDate: string;
  isTrialEnd: boolean;
  /** Validated https/http billing/cancellation link so the user can jump straight to cancel. */
  cancelUrl: string | null;
  categoryIdentifier: typeof CATEGORY_WITH_BILLING | typeof CATEGORY_BASIC;
}

/** Accepts only http(s) URLs so notifications can never launch javascript:/file:/custom schemes. */
export function sanitizeBillingUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function clampLeadDays(raw: number | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 3;
  return Math.max(0, Math.min(30, Math.round(raw)));
}

function makeLocalNineAm(isoDate: string): Date {
  const base = parseLocalDate(isoDate);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), 9, 0, 0, 0);
}

/**
 * Computes every upcoming renewal and free-trial alert for active subscriptions.
 *
 * Rules:
 * - Always uses `getEffectiveChargeDate` and `isTrialEndOccurrence` (never re-derives trial math).
 * - Schedules at 9:00 AM local time, `reminderDaysBefore` days before the charge date.
 * - If the lead-day reminder already passed earlier today (or days ago), falls back to
 *   9:00 AM on the charge day itself if that is still in the future, so urgent bills aren't silently missed.
 * - Includes the service's validated billing/cancellation URL so tapping the action button
 *   opens the official cancel page immediately.
 */
export function buildRenewalNotificationPayloads(
  subscriptions: readonly Subscription[],
  homeCurrency: CurrencyCode,
  today: string = getTodayLocalDateString(),
  now: Date = new Date()
): RenewalNotificationPayload[] {
  const payloads: RenewalNotificationPayload[] = [];
  const nowMs = now.getTime();

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;

    const effectiveDate = getEffectiveChargeDate(sub, today);
    if (effectiveDate < today) continue;

    const leadDays = clampLeadDays(sub.reminderDaysBefore);
    const idealRemindDate =
      leadDays > 0 ? addDaysToDateString(effectiveDate, -leadDays) : effectiveDate;
    let remindOnDate = idealRemindDate;
    let fireAt = makeLocalNineAm(idealRemindDate);

    // If the lead-day reminder time has already passed, fall back to 9:00 AM on the charge day
    // itself (if still ahead), so urgent upcoming trials/bills still notify the user.
    if (fireAt.getTime() <= nowMs) {
      const sameDayNineAm = makeLocalNineAm(effectiveDate);
      if (sameDayNineAm.getTime() > nowMs) {
        remindOnDate = effectiveDate;
        fireAt = sameDayNineAm;
      } else {
        continue;
      }
    }

    const isTrialEnd = isTrialEndOccurrence(sub, effectiveDate);
    const actualLead = Math.max(
      0,
      Math.round(
        (parseLocalDate(effectiveDate).getTime() - parseLocalDate(remindOnDate).getTime()) /
          86_400_000
      )
    );
    const amountHome = convertCurrency(sub.amount, sub.currency, homeCurrency);
    const formattedAmount = formatCurrency(amountHome, homeCurrency);
    const friendlyChargeDate = formatFriendlyDate(effectiveDate, { weekday: true }, today);
    const cancelUrl = sanitizeBillingUrl(sub.cancelUrl);

    const whenText =
      actualLead === 0
        ? 'today'
        : actualLead === 1
          ? 'tomorrow'
          : `in ${actualLead} days`;

    const title = isTrialEnd
      ? `${sub.name} trial ends ${whenText}`
      : `${sub.name} renews ${whenText}`;

    const actionHint = cancelUrl
      ? 'Tap Open billing page to cancel right away.'
      : 'Tap to review in Subtrak.';

    const body = isTrialEnd
      ? `Turns paid (${formattedAmount}) on ${friendlyChargeDate}. ${actionHint}`
      : `${formattedAmount} bills on ${friendlyChargeDate}. ${actionHint}`;

    payloads.push({
      id: `subtrak-alert-${sub.id}-${effectiveDate}`,
      subId: sub.id,
      serviceName: sub.name,
      title,
      body,
      fireAt,
      effectiveDate,
      remindOnDate,
      isTrialEnd,
      cancelUrl,
      categoryIdentifier: cancelUrl ? CATEGORY_WITH_BILLING : CATEGORY_BASIC,
    });
  }

  return payloads.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}
