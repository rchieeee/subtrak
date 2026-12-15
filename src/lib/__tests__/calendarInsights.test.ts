/// <reference types="jest" />
import { getMonthCharges } from '../calendarInsights';
import { convertCurrency } from '../money';
import type { Subscription } from '../../types/subscription';

function makeSub(id: string, overrides: Partial<Subscription> = {}): Subscription {
  return {
    id,
    name: id,
    amount: 10,
    currency: 'USD',
    cycleUnit: 'month',
    cycleCount: 1,
    nextBillingDate: '2026-12-03',
    categoryId: 'entertainment',
    paymentMethod: 'Visa',
    reminderDaysBefore: 3,
    isTrial: false,
    status: 'active',
    color: '#059669',
    iconText: 'SB',
    priceHistory: [],
    usageCheckins: [],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('getMonthCharges', () => {
  test('lists each active charge once, earliest first, and sums the month', () => {
    const res = getMonthCharges(
      [
        makeSub('netflix', { nextBillingDate: '2026-12-21', amount: 15.49 }),
        makeSub('spotify', { nextBillingDate: '2026-12-09', amount: 11.99 }),
      ],
      2026,
      11,
      'USD'
    );
    expect(res.events.map((e) => e.date)).toEqual(['2026-12-09', '2026-12-21']);
    expect(res.total).toBeCloseTo(27.48, 2);
    expect(res.byDate.get('2026-12-21')?.[0].subscription.id).toBe('netflix');
  });

  test('leaves out cancelled plans', () => {
    const res = getMonthCharges(
      [makeSub('gone', { status: 'cancelled', cancelledAt: '2026-11-30' })],
      2026,
      11,
      'USD'
    );
    expect(res.events).toHaveLength(0);
    expect(res.total).toBe(0);
  });

  test('marks the trial end as the first paid charge', () => {
    const res = getMonthCharges(
      [makeSub('chatgpt', { isTrial: true, trialEndsAt: '2026-12-17', nextBillingDate: '2026-12-17' })],
      2026,
      11,
      'USD'
    );
    expect(res.events).toHaveLength(1);
    expect(res.events[0].date).toBe('2026-12-17');
    expect(res.events[0].isTrialEnd).toBe(true);
  });

  test('converts other currencies into the home currency', () => {
    const res = getMonthCharges(
      [makeSub('eur', { currency: 'EUR', amount: 9.99 })],
      2026,
      11,
      'USD'
    );
    expect(res.total).toBeCloseTo(convertCurrency(9.99, 'EUR', 'USD'), 5);
  });

  test('a weekly plan appears on every matching day of the month', () => {
    const res = getMonthCharges(
      [makeSub('weekly', { cycleUnit: 'week', nextBillingDate: '2026-12-01' })],
      2026,
      11,
      'USD'
    );
    expect(res.events.map((e) => e.date)).toEqual([
      '2026-12-01',
      '2026-12-08',
      '2026-12-15',
      '2026-12-22',
      '2026-12-29',
    ]);
  });
});
