import { CURRENCIES } from '../data/currencies';
import type {
  BillingCycleUnit,
  CategoryId,
  CurrencyCode,
  Subscription,
  UsageCheckin,
} from '../types/subscription';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const AVG_DAYS_PER_MONTH = 365.25 / 12;

export function getTodayLocalDateString(now: Date = new Date()): string {
  return formatLocalDate(now);
}

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), today.getDate());
  }
  const [year, month, day] = parts;
  return new Date(year, month - 1, day);
}

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = parseLocalDate(dateStr);
  return formatLocalDate(parsed) === dateStr;
}

function getDaysInMonth(year: number, monthIndexZeroBased: number): number {
  return new Date(year, monthIndexZeroBased + 1, 0).getDate();
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

/**
 * Adds N billing cycles to a YYYY-MM-DD local date, clamping end-of-month dates
 * cleanly (e.g. Jan 31 + 1 month -> Feb 28 or Feb 29).
 */
export function addCycle(
  dateStr: string,
  cycleUnit: BillingCycleUnit,
  cycleCount: number = 1
): string {
  const count = Math.max(1, Math.floor(cycleCount) || 1);
  const base = parseLocalDate(dateStr);

  if (cycleUnit === 'day') {
    base.setDate(base.getDate() + count);
    return formatLocalDate(base);
  }
  if (cycleUnit === 'week') {
    base.setDate(base.getDate() + count * 7);
    return formatLocalDate(base);
  }

  const monthsToAdd =
    cycleUnit === 'month' ? count : cycleUnit === 'quarter' ? count * 3 : count * 12;

  const targetMonthTotal = base.getFullYear() * 12 + base.getMonth() + monthsToAdd;
  const targetYear = Math.floor(targetMonthTotal / 12);
  const targetMonth = targetMonthTotal % 12;
  const clampedDay = Math.min(base.getDate(), getDaysInMonth(targetYear, targetMonth));
  return formatLocalDate(new Date(targetYear, targetMonth, clampedDay));
}

/**
 * Advances a billing date forward by whole cycles until it is >= referenceDateStr.
 * Preserves the original anchor day across month-length variations where possible.
 */
export function getNextBillingDate(
  anchorDateStr: string,
  cycleUnit: BillingCycleUnit,
  cycleCount: number = 1,
  referenceDateStr: string = getTodayLocalDateString()
): string {
  const count = Math.max(1, Math.floor(cycleCount) || 1);
  if (anchorDateStr >= referenceDateStr) return anchorDateStr;

  let step = 1;
  let candidate = addCycle(anchorDateStr, cycleUnit, count * step);

  // Guard loop with fast bound in case an anchor date is many years in the past
  while (candidate < referenceDateStr && step < 5000) {
    step += 1;
    candidate = addCycle(anchorDateStr, cycleUnit, count * step);
  }
  return candidate;
}

type ChargeScheduleFields = Pick<
  Subscription,
  'status' | 'isTrial' | 'trialEndsAt' | 'nextBillingDate' | 'cycleUnit' | 'cycleCount'
>;

/** The day a free trial converts into its first paid charge, or undefined when not a trial. */
export function getTrialEndDate(sub: ChargeScheduleFields): string | undefined {
  if (!sub.isTrial) return undefined;
  return sub.trialEndsAt || sub.nextBillingDate;
}

/**
 * A trial is only "live" until its end date. After that day the plan has
 * converted into a paid subscription and must be treated as a normal renewal.
 */
export function isTrialActive(
  sub: ChargeScheduleFields,
  referenceDateStr: string = getTodayLocalDateString()
): boolean {
  const trialEnd = getTrialEndDate(sub);
  return sub.status === 'active' && Boolean(trialEnd) && trialEnd! >= referenceDateStr;
}

/**
 * Next date money leaves the account: the trial end while a trial is live,
 * otherwise the next cycle on or after the reference date. Converted trials
 * keep billing on the trial-end anchor (trial ends Dec 1 → Jan 1, Feb 1, …).
 */
export function getEffectiveChargeDate(
  sub: ChargeScheduleFields,
  referenceDateStr: string = getTodayLocalDateString()
): string {
  const trialEnd = getTrialEndDate(sub);
  const anchor = trialEnd ?? sub.nextBillingDate;
  return getNextBillingDate(anchor, sub.cycleUnit, sub.cycleCount, referenceDateStr);
}

/** True when this calendar occurrence is the trial-to-paid conversion day. */
export function isTrialEndOccurrence(sub: ChargeScheduleFields, dateStr: string): boolean {
  return sub.status === 'active' && getTrialEndDate(sub) === dateStr;
}

export function getDaysUntil(
  targetDateStr: string,
  referenceDateStr: string = getTodayLocalDateString()
): number {
  const target = parseLocalDate(targetDateStr);
  const ref = parseLocalDate(referenceDateStr);
  const utcTarget = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  const utcRef = Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate());
  return Math.round((utcTarget - utcRef) / MS_PER_DAY);
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Human date for UI copy, never raw ISO: "Dec 17", "Thu, Dec 17", and the
 * year only when it differs from the reference year ("Jan 2, 2027").
 */
export function formatFriendlyDate(
  dateStr: string,
  options: { weekday?: boolean } = {},
  referenceDateStr: string = getTodayLocalDateString()
): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const d = parseLocalDate(dateStr);
  const sameYear = dateStr.slice(0, 4) === referenceDateStr.slice(0, 4);
  const core = `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}${sameYear ? '' : `, ${d.getFullYear()}`}`;
  return options.weekday ? `${WEEKDAYS_SHORT[d.getDay()]}, ${core}` : core;
}

export function formatCountdownLabel(daysUntil: number): string {
  if (daysUntil < 0) {
    const ago = Math.abs(daysUntil);
    return ago === 1 ? '1 day ago' : `${ago} days ago`;
  }
  if (daysUntil === 0) return 'Today';
  if (daysUntil === 1) return 'Tomorrow';
  return `In ${daysUntil} days`;
}

export function formatCycleLabel(cycleUnit: BillingCycleUnit, cycleCount: number = 1): string {
  const count = Math.max(1, Math.floor(cycleCount) || 1);
  if (count === 1) {
    switch (cycleUnit) {
      case 'day':
        return 'Daily';
      case 'week':
        return 'Weekly';
      case 'month':
        return 'Monthly';
      case 'quarter':
        return 'Quarterly';
      case 'year':
        return 'Yearly';
    }
  }
  const unitName = cycleUnit === 'quarter' ? 'quarter' : cycleUnit;
  return `Every ${count} ${unitName}s`;
}

export function normalizeToMonthly(
  amount: number,
  cycleUnit: BillingCycleUnit,
  cycleCount: number = 1
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const count = Math.max(1, Math.floor(cycleCount) || 1);

  switch (cycleUnit) {
    case 'day':
      return (amount * AVG_DAYS_PER_MONTH) / count;
    case 'week':
      return (amount * (52 / 12)) / count;
    case 'month':
      return amount / count;
    case 'quarter':
      return amount / (count * 3);
    case 'year':
      return amount / (count * 12);
  }
}

export function normalizeToYearly(
  amount: number,
  cycleUnit: BillingCycleUnit,
  cycleCount: number = 1
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const count = Math.max(1, Math.floor(cycleCount) || 1);

  switch (cycleUnit) {
    case 'day':
      return (amount * 365.25) / count;
    case 'week':
      return (amount * 52) / count;
    case 'month':
      return (amount * 12) / count;
    case 'quarter':
      return (amount * 4) / count;
    case 'year':
      return amount / count;
  }
}

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  customRates?: Partial<Record<CurrencyCode, number>>
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  const fromRate = customRates?.[from] ?? CURRENCIES[from]?.rateFromUsd ?? 1;
  const toRate = customRates?.[to] ?? CURRENCIES[to]?.rateFromUsd ?? 1;
  if (fromRate <= 0) return amount;
  const usdValue = amount / fromRate;
  return usdValue * toRate;
}

export function roundCurrencyAmount(amount: number, currency: CurrencyCode): number {
  const meta = CURRENCIES[currency] ?? CURRENCIES.USD;
  const factor = Math.pow(10, meta.decimals);
  return Math.round((Number.isFinite(amount) ? amount : 0) * factor) / factor;
}

/**
 * Strictly parses a user-typed price string. Supports optional thousands commas
 * (e.g. "1,500" or "12,345.67") and rejects negatives, trailing text, or broken commas.
 */
export function parseAmountInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed || !/\d/.test(trimmed)) return Number.NaN;
  if (!/^(\d{1,3}(,\d{3})+|\d*)(\.\d+)?$/.test(trimmed)) return Number.NaN;
  const parsed = Number(trimmed.replace(/,/g, ''));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number.NaN;
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const meta = CURRENCIES[currency] ?? CURRENCIES.USD;
  const safe = Number.isFinite(amount) ? amount : 0;
  const absFormatted = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return `${safe < 0 ? '-' : ''}${meta.symbol}${absFormatted}`;
}

/**
 * Returns every YYYY-MM-DD occurrence in a given (year, monthIndexZeroBased) for an active subscription.
 * If the subscription is an active trial with trialEndsAt inside that month, returns trialEndsAt.
 */
export function getOccurrencesInMonth(
  sub: Subscription,
  year: number,
  monthIndexZeroBased: number
): string[] {
  if (sub.status !== 'active') return [];
  const monthStart = formatLocalDate(new Date(year, monthIndexZeroBased, 1));
  const monthEnd = formatLocalDate(
    new Date(year, monthIndexZeroBased, getDaysInMonth(year, monthIndexZeroBased))
  );

  // A trial's first paid charge lands on its end date, then repeats every cycle
  // (previously a trial vanished from every month after it ended).
  const anchor = getTrialEndDate(sub) ?? sub.nextBillingDate;
  if (anchor > monthEnd) return [];

  const results: string[] = [];
  const count = Math.max(1, Math.floor(sub.cycleCount) || 1);

  // Always step from the original anchor so end-of-month clamping never drifts.
  // The guard is generous: the old 400-step cap silently dropped daily plans
  // whose stored date was more than ~13 months stale.
  let step = 0;
  let date = anchor;
  while (date <= monthEnd && step < 20000) {
    if (date >= monthStart) results.push(date);
    step += 1;
    date = addCycle(anchor, sub.cycleUnit, count * step);
  }
  return results;
}

export interface CategorySpendItem {
  categoryId: CategoryId;
  monthlyAmount: number;
  percentage: number;
  count: number;
}

export interface UpcomingRenewalItem {
  subscription: Subscription;
  effectiveDate: string;
  daysUntil: number;
  homeAmount: number;
}

export interface DashboardTotals {
  monthlyTotal: number;
  yearlyTotal: number;
  monthlySavings: number;
  yearlySavings: number;
  activeCount: number;
  trialCount: number;
  cancelledCount: number;
  upcomingTrials: UpcomingRenewalItem[];
  upcomingRenewals: UpcomingRenewalItem[];
  categoryBreakdown: CategorySpendItem[];
}

export function calculateDashboardTotals(
  subscriptions: Subscription[],
  homeCurrency: CurrencyCode,
  referenceDateStr: string = getTodayLocalDateString()
): DashboardTotals {
  let monthlyTotal = 0;
  let yearlyTotal = 0;
  let monthlySavings = 0;
  let yearlySavings = 0;
  let activeCount = 0;
  let trialCount = 0;
  let cancelledCount = 0;

  const categoryMap = new Map<CategoryId, { amount: number; count: number }>();
  const upcomingTrials: UpcomingRenewalItem[] = [];
  const upcomingRenewals: UpcomingRenewalItem[] = [];

  for (const sub of subscriptions) {
    const convertedAmount = convertCurrency(sub.amount, sub.currency, homeCurrency);
    const subMonthly = normalizeToMonthly(convertedAmount, sub.cycleUnit, sub.cycleCount);
    const subYearly = normalizeToYearly(convertedAmount, sub.cycleUnit, sub.cycleCount);

    if (sub.status === 'cancelled') {
      cancelledCount += 1;
      monthlySavings += subMonthly;
      yearlySavings += subYearly;
      continue;
    }

    activeCount += 1;
    monthlyTotal += subMonthly;
    yearlyTotal += subYearly;

    const existingCat = categoryMap.get(sub.categoryId) ?? { amount: 0, count: 0 };
    categoryMap.set(sub.categoryId, {
      amount: existingCat.amount + subMonthly,
      count: existingCat.count + 1,
    });

    const effectiveDate = getEffectiveChargeDate(sub, referenceDateStr);
    const daysUntil = getDaysUntil(effectiveDate, referenceDateStr);

    // Only live trials count. An expired trial has already converted to paid and
    // used to linger here forever with a negative countdown.
    if (isTrialActive(sub, referenceDateStr)) {
      trialCount += 1;
      if (daysUntil <= 7) {
        upcomingTrials.push({
          subscription: sub,
          effectiveDate,
          daysUntil,
          homeAmount: convertedAmount,
        });
      }
    }

    if (daysUntil >= 0 && daysUntil <= 30) {
      upcomingRenewals.push({
        subscription: sub,
        effectiveDate,
        daysUntil,
        homeAmount: convertedAmount,
      });
    }
  }

  upcomingTrials.sort((a, b) => a.daysUntil - b.daysUntil);
  upcomingRenewals.sort((a, b) => a.daysUntil - b.daysUntil);

  const categoryBreakdown: CategorySpendItem[] = Array.from(categoryMap.entries())
    .map(([categoryId, data]) => ({
      categoryId,
      monthlyAmount: data.amount,
      percentage: monthlyTotal > 0 ? Math.round((data.amount / monthlyTotal) * 100) : 0,
      count: data.count,
    }))
    .sort((a, b) => b.monthlyAmount - a.monthlyAmount);

  return {
    monthlyTotal,
    yearlyTotal,
    monthlySavings,
    yearlySavings,
    activeCount,
    trialCount,
    cancelledCount,
    upcomingTrials,
    upcomingRenewals,
    categoryBreakdown,
  };
}

export type WorthItVerdict = 'great' | 'fair' | 'low' | 'unused';

export interface WorthItResult {
  usesLast30Days: number;
  costPerUse: number | null;
  verdict: WorthItVerdict;
  label: string;
}

export function calculateWorthIt(
  monthlyAmountInHomeCurrency: number,
  checkins: UsageCheckin[] | undefined,
  referenceDateStr: string = getTodayLocalDateString(),
  currency: CurrencyCode = 'USD'
): WorthItResult {
  const cutoff = addDaysToDateString(referenceDateStr, -30);
  const safeCheckins = Array.isArray(checkins) ? checkins : [];
  const usesLast30Days = safeCheckins.filter(
    (c) => c.checkedInAt >= cutoff && c.checkedInAt <= referenceDateStr
  ).length;

  if (usesLast30Days === 0) {
    return {
      usesLast30Days: 0,
      costPerUse: null,
      verdict: 'unused',
      label: 'No check-ins in 30d',
    };
  }

  const costPerUse = monthlyAmountInHomeCurrency / usesLast30Days;
  const costPerUseUsd = convertCurrency(costPerUse, currency, 'USD');
  if (usesLast30Days >= 8 || costPerUseUsd <= 2) {
    return {
      usesLast30Days,
      costPerUse,
      verdict: 'great',
      label: 'Great value',
    };
  }
  if (usesLast30Days >= 3 || costPerUseUsd <= 6) {
    return {
      usesLast30Days,
      costPerUse,
      verdict: 'fair',
      label: 'Fair use',
    };
  }
  return {
    usesLast30Days,
    costPerUse,
    verdict: 'low',
    label: 'Barely used — consider cancelling',
  };
}
