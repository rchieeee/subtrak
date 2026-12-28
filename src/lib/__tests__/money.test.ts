/// <reference types="jest" />
import {
  canAddActiveSubscription,
  FREE_ACTIVE_LIMIT,
  getRemainingFreeSlots,
  hasPlus,
} from '../entitlements';
import {
  addCycle,
  calculateDashboardTotals,
  calculateWorthIt,
  convertCurrency,
  formatCurrency,
  formatFriendlyDate,
  formatLocalDate,
  getDaysUntil,
  getEffectiveChargeDate,
  getNextBillingDate,
  getOccurrencesInMonth,
  isTrialActive,
  normalizeToMonthly,
  normalizeToYearly,
  parseAmountInput,
  parseLocalDate,
  roundCurrencyAmount,
} from '../money';
import type { Subscription } from '../../types/subscription';

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 'sub_1',
    name: 'Netflix',
    amount: 15,
    currency: 'USD',
    cycleUnit: 'month',
    cycleCount: 1,
    nextBillingDate: '2026-12-20',
    categoryId: 'entertainment',
    paymentMethod: 'Visa',
    reminderDaysBefore: 3,
    isTrial: false,
    status: 'active',
    color: '#E50914',
    iconText: 'N',
    priceHistory: [],
    usageCheckins: [],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('normalizeToMonthly and normalizeToYearly', () => {
  test('handles standard monthly, quarterly, yearly, weekly, daily cycles', () => {
    expect(normalizeToMonthly(10, 'month', 1)).toBeCloseTo(10, 4);
    expect(normalizeToYearly(10, 'month', 1)).toBeCloseTo(120, 4);

    expect(normalizeToMonthly(30, 'quarter', 1)).toBeCloseTo(10, 4);
    expect(normalizeToYearly(30, 'quarter', 1)).toBeCloseTo(120, 4);

    expect(normalizeToMonthly(120, 'year', 1)).toBeCloseTo(10, 4);
    expect(normalizeToYearly(120, 'year', 1)).toBeCloseTo(120, 4);

    expect(normalizeToYearly(10, 'week', 1)).toBeCloseTo(520, 4);
    expect(normalizeToMonthly(10, 'week', 1)).toBeCloseTo((10 * 52) / 12, 4);

    expect(normalizeToYearly(2, 'day', 1)).toBeCloseTo(730.5, 4);
  });

  test('handles custom cycleCount values', () => {
    expect(normalizeToMonthly(20, 'month', 2)).toBeCloseTo(10, 4);
    expect(normalizeToYearly(20, 'month', 2)).toBeCloseTo(120, 4);

    expect(normalizeToYearly(14, 'day', 14)).toBeCloseTo(365.25, 4);
  });
});

describe('date calculations and clamping', () => {
  test('addCycle clamps month-end dates properly across regular and leap years', () => {
    expect(addCycle('2026-01-31', 'month', 1)).toBe('2026-02-28');
    expect(addCycle('2028-01-31', 'month', 1)).toBe('2028-02-29');
    expect(addCycle('2026-12-31', 'quarter', 1)).toBe('2027-03-31');
    expect(addCycle('2024-02-29', 'year', 1)).toBe('2025-02-28');
    expect(addCycle('2026-12-13', 'week', 2)).toBe('2026-12-27');
  });

  test('getNextBillingDate rolls past dates forward to reference date or later', () => {
    expect(getNextBillingDate('2026-10-15', 'month', 1, '2026-12-13')).toBe('2026-12-15');
    expect(getNextBillingDate('2026-12-13', 'month', 1, '2026-12-13')).toBe('2026-12-13');
    expect(getNextBillingDate('2026-12-01', 'week', 1, '2026-12-13')).toBe('2026-12-15');
  });

  test('getDaysUntil computes exact local calendar day deltas', () => {
    expect(getDaysUntil('2026-12-13', '2026-12-13')).toBe(0);
    expect(getDaysUntil('2026-12-14', '2026-12-13')).toBe(1);
    expect(getDaysUntil('2026-12-11', '2026-12-13')).toBe(-2);
  });

  test('getOccurrencesInMonth lists weekly, monthly, and trial dates inside month', () => {
    const weekly = makeSub({ nextBillingDate: '2026-12-06', cycleUnit: 'week' });
    expect(getOccurrencesInMonth(weekly, 2026, 11)).toEqual([
      '2026-12-06',
      '2026-12-13',
      '2026-12-20',
      '2026-12-27',
    ]);

    const trial = makeSub({
      isTrial: true,
      trialEndsAt: '2026-12-16',
      nextBillingDate: '2026-12-16',
    });
    expect(getOccurrencesInMonth(trial, 2026, 11)).toEqual(['2026-12-16']);
  });
});

describe('currency conversion and formatting', () => {
  test('converts and formats currencies cleanly', () => {
    expect(convertCurrency(10, 'USD', 'USD')).toBe(10);
    const php = convertCurrency(10, 'USD', 'PHP', { USD: 1, PHP: 58 });
    expect(php).toBeCloseTo(580, 4);
    expect(convertCurrency(580, 'PHP', 'USD', { USD: 1, PHP: 58 })).toBeCloseTo(10, 4);

    expect(formatCurrency(15.49, 'USD')).toBe('$15.49');
    expect(formatCurrency(1500, 'JPY')).toBe('¥1,500');
  });

  test('rounds amounts cleanly per currency decimals', () => {
    expect(roundCurrencyAmount(901.5184, 'PHP')).toBe(901.52);
    expect(roundCurrencyAmount(15.494, 'USD')).toBe(15.49);
    expect(roundCurrencyAmount(2354.6, 'JPY')).toBe(2355);
    expect(roundCurrencyAmount(20123.4, 'KRW')).toBe(20123);
  });

  test('parseAmountInput handles thousands commas and rejects malformed input', () => {
    expect(parseAmountInput('15')).toBe(15);
    expect(parseAmountInput('15.49')).toBe(15.49);
    expect(parseAmountInput('.50')).toBe(0.5);
    expect(parseAmountInput('1,500')).toBe(1500);
    expect(parseAmountInput(' 12,345.67 ')).toBe(12345.67);
    expect(parseAmountInput('0')).toBe(0);

    expect(Number.isNaN(parseAmountInput(''))).toBe(true);
    expect(Number.isNaN(parseAmountInput('   '))).toBe(true);
    expect(Number.isNaN(parseAmountInput('-5'))).toBe(true);
    expect(Number.isNaN(parseAmountInput('15.49abc'))).toBe(true);
    expect(Number.isNaN(parseAmountInput('1,2'))).toBe(true);
    expect(Number.isNaN(parseAmountInput('abc'))).toBe(true);
    expect(Number.isNaN(parseAmountInput('.'))).toBe(true);
  });
});

describe('dashboard totals, worth-it score, and entitlements', () => {
  test('calculateDashboardTotals separates active spend, savings, and urgent trials', () => {
    const subs: Subscription[] = [
      makeSub({
        id: '1',
        name: 'Netflix',
        amount: 15,
        cycleUnit: 'month',
        nextBillingDate: '2026-12-18',
        categoryId: 'entertainment',
      }),
      makeSub({
        id: '2',
        name: 'Canva',
        amount: 120,
        cycleUnit: 'year',
        nextBillingDate: '2026-12-25',
        categoryId: 'ai_productivity',
      }),
      makeSub({
        id: '3',
        name: 'ChatGPT Trial',
        amount: 20,
        cycleUnit: 'month',
        isTrial: true,
        trialEndsAt: '2026-12-15',
        nextBillingDate: '2026-12-15',
        categoryId: 'ai_productivity',
      }),
      makeSub({
        id: '4',
        name: 'Gym',
        amount: 35,
        cycleUnit: 'month',
        status: 'cancelled',
        cancelledAt: '2026-12-10',
        categoryId: 'fitness_health',
      }),
    ];

    const totals = calculateDashboardTotals(subs, 'USD', '2026-12-13');
    expect(totals.activeCount).toBe(3);
    expect(totals.trialCount).toBe(1);
    expect(totals.cancelledCount).toBe(1);
    expect(totals.monthlyTotal).toBeCloseTo(15 + 10 + 20, 4);
    expect(totals.yearlyTotal).toBeCloseTo(180 + 120 + 240, 4);
    expect(totals.monthlySavings).toBeCloseTo(35, 4);
    expect(totals.yearlySavings).toBeCloseTo(420, 4);
    expect(totals.upcomingTrials).toHaveLength(1);
    expect(totals.upcomingTrials[0].daysUntil).toBe(2);
    expect(totals.categoryBreakdown[0].categoryId).toBe('ai_productivity');
  });

  test('calculateWorthIt computes usage cost per use and verdict', () => {
    const unused = calculateWorthIt(20, [], '2026-12-13');
    expect(unused.verdict).toBe('unused');
    expect(unused.costPerUse).toBeNull();

    const great = calculateWorthIt(
      12,
      Array.from({ length: 10 }, (_, idx) => ({
        id: String(idx),
        checkedInAt: '2026-12-10',
      })),
      '2026-12-13'
    );
    expect(great.verdict).toBe('great');
    expect(great.costPerUse).toBeCloseTo(1.2, 4);

    // Non-USD currencies compare against USD thresholds instead of raw local units.
    const twoUses = [
      { id: 'u1', checkedInAt: '2026-12-10' },
      { id: 'u2', checkedInAt: '2026-12-11' },
    ];
    const phpGreat = calculateWorthIt(149, twoUses, '2026-12-13', 'PHP');
    expect(phpGreat.costPerUse).toBeCloseTo(74.5, 4);
    expect(phpGreat.verdict).toBe('great');

    const jpyFair = calculateWorthIt(1500, twoUses, '2026-12-13', 'JPY');
    expect(jpyFair.costPerUse).toBeCloseTo(750, 4);
    expect(jpyFair.verdict).toBe('fair');

    const phpLow = calculateWorthIt(
      1200,
      [{ id: 'u1', checkedInAt: '2026-12-10' }],
      '2026-12-13',
      'PHP'
    );
    expect(phpLow.verdict).toBe('low');

    const missingCheckins = calculateWorthIt(15.49, undefined, '2026-12-13', 'USD');
    expect(missingCheckins.usesLast30Days).toBe(0);
    expect(missingCheckins.verdict).toBe('unused');
  });

  test('entitlement helpers enforce the Free limit; "pro" without a valid key is Free', () => {
    const free = { plan: 'free' as const, expiresAt: null };
    const keyless = { plan: 'pro' as const, expiresAt: null };

    expect(hasPlus(free)).toBe(false);
    expect(hasPlus(keyless)).toBe(false);
    expect(canAddActiveSubscription(FREE_ACTIVE_LIMIT - 1, free)).toBe(true);
    expect(canAddActiveSubscription(FREE_ACTIVE_LIMIT, free)).toBe(false);
    expect(canAddActiveSubscription(FREE_ACTIVE_LIMIT, keyless)).toBe(false);
    expect(getRemainingFreeSlots(0, free)).toBe(FREE_ACTIVE_LIMIT);
    expect(getRemainingFreeSlots(2, free)).toBe(1);
    expect(getRemainingFreeSlots(5, free)).toBe(0);
    // Plus and Pro with real signed keys are covered in entitlements.test.ts.
  });
});

describe('trial conversion (regression: expired trials never billed)', () => {
  const trial = makeSub({
    id: 't1',
    name: 'ChatGPT Plus',
    amount: 20,
    isTrial: true,
    trialEndsAt: '2026-12-01',
    nextBillingDate: '2026-12-01',
  });

  test('a trial is live through its end date and converted after it', () => {
    expect(isTrialActive(trial, '2026-11-30')).toBe(true);
    expect(isTrialActive(trial, '2026-12-01')).toBe(true);
    expect(isTrialActive(trial, '2026-12-02')).toBe(false);
  });

  test('a converted trial keeps billing every cycle from its end date', () => {
    expect(getEffectiveChargeDate(trial, '2026-11-20')).toBe('2026-12-01');
    expect(getEffectiveChargeDate(trial, '2026-12-15')).toBe('2027-01-01');
    expect(getOccurrencesInMonth(trial, 2027, 1)).toEqual(['2027-02-01']);
  });

  test('dashboard drops expired trials from alerts but lists their next renewal', () => {
    const totals = calculateDashboardTotals([trial], 'USD', '2026-12-15');
    expect(totals.trialCount).toBe(0);
    expect(totals.upcomingTrials).toHaveLength(0);
    expect(totals.upcomingRenewals).toHaveLength(1);
    expect(totals.upcomingRenewals[0].effectiveDate).toBe('2027-01-01');
  });

  test('a stale daily plan still appears in the calendar (old 400-step cap)', () => {
    const daily = makeSub({ cycleUnit: 'day', nextBillingDate: '2024-01-01' });
    expect(getOccurrencesInMonth(daily, 2026, 11)).toHaveLength(31);
  });
});

describe('formatFriendlyDate', () => {
  test('formats human dates and only shows the year when it differs', () => {
    expect(formatFriendlyDate('2026-12-17', {}, '2026-12-15')).toBe('Dec 17');
    expect(formatFriendlyDate('2026-12-17', { weekday: true }, '2026-12-15')).toBe('Thu, Dec 17');
    expect(formatFriendlyDate('2027-01-02', {}, '2026-12-15')).toBe('Jan 2, 2027');
    expect(formatFriendlyDate('not-a-date')).toBe('not-a-date');
  });
});

describe('date picker round trip', () => {
  it('returns the same YYYY-MM-DD after parse and format', () => {
    for (const d of ['2026-01-01', '2026-02-28', '2028-02-29', '2026-12-31']) {
      expect(formatLocalDate(parseLocalDate(d))).toBe(d);
    }
  });

  it('falls back to today for an empty or broken value', () => {
    const today = formatLocalDate(new Date());
    expect(formatLocalDate(parseLocalDate(''))).toBe(today);
    expect(formatLocalDate(parseLocalDate('not-a-date'))).toBe(today);
  });
});
