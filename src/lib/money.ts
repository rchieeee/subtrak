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

  if (sub.isTrial && sub.trialEndsAt) {
    if (sub.trialEndsAt >= monthStart && sub.trialEndsAt <= monthEnd) {
      return [sub.trialEndsAt];
    }
    return [];
  }

  const results: string[] = [];
  const count = Math.max(1, Math.floor(sub.cycleCount) || 1);
  let anchor = sub.nextBillingDate;

  // Walk forward from nextBillingDate up through monthEnd
  if (anchor <= monthEnd) {
    let step = 0;
    let date = anchor;
    while (date <= monthEnd && step < 400) {
      if (date >= monthStart) {
        results.push(date);
      }
      step += 1;
      date = addCycle(anchor, sub.cycleUnit, count * step);
    }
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

    if (sub.isTrial) {
      trialCount += 1;
      const trialDate = sub.trialEndsAt || sub.nextBillingDate;
      const daysUntilTrial = getDaysUntil(trialDate, referenceDateStr);
      if (daysUntilTrial <= 7) {
        upcomingTrials.push({
          subscription: sub,
          effectiveDate: trialDate,
          daysUntil: daysUntilTrial,
          homeAmount: convertedAmount,
        });
      }
    }

    const effectiveDate =
      sub.isTrial && sub.trialEndsAt
        ? sub.trialEndsAt
        : getNextBillingDate(sub.nextBillingDate, sub.cycleUnit, sub.cycleCount, referenceDateStr);
    const daysUntil = getDaysUntil(effectiveDate, referenceDateStr);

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
  checkins: UsageCheckin[],
  referenceDateStr: string = getTodayLocalDateString()
): WorthItResult {
  const cutoff = addDaysToDateString(referenceDateStr, -30);
  const usesLast30Days = checkins.filter(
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
  if (usesLast30Days >= 8 || costPerUse <= 2) {
    return {
      usesLast30Days,
      costPerUse,
      verdict: 'great',
      label: 'Great value',
    };
  }
  if (usesLast30Days >= 3 || costPerUse <= 6) {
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
