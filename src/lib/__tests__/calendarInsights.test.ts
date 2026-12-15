/// <reference types="jest" />
import {
  computeMonthlyWeekRhythm,
  formatShortCalendarDate,
  type CalendarBillEvent,
} from '../calendarInsights';
import type { Subscription } from '../../types/subscription';

function makeSub(id: string, isTrial = false): Subscription {
  return {
    id,
    name: id,
    amount: 10,
    currency: 'USD',
    cycleUnit: 'month',
    cycleCount: 1,
    nextBillingDate: '2026-12-01',
    categoryId: 'entertainment',
    paymentMethod: 'Visa',
    reminderDaysBefore: 3,
    isTrial,
    status: 'active',
    color: '#059669',
    iconText: 'SB',
    priceHistory: [],
    usageCheckins: [],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

describe('calendarInsights helpers', () => {
  test('formatShortCalendarDate formats human weekday, month and day', () => {
    expect(formatShortCalendarDate('2026-12-16')).toBe('Wed, Dec 16');
  });

  test('computeMonthlyWeekRhythm buckets bills across 4 weeks and detects heaviest week', () => {
    const events: CalendarBillEvent[] = [
      { date: '2026-12-02', subscription: makeSub('a', true), homeAmount: 20 },
      { date: '2026-12-10', subscription: makeSub('b', false), homeAmount: 15.49 },
      { date: '2026-12-12', subscription: makeSub('c', false), homeAmount: 19.99 },
      { date: '2026-12-28', subscription: makeSub('d', false), homeAmount: 5 },
    ];

    const res = computeMonthlyWeekRhythm(events, 2026, 11);
    expect(res.weeks).toHaveLength(4);
    expect(res.trialEventCount).toBe(1);

    expect(res.weeks[0].billCount).toBe(1);
    expect(res.weeks[0].trialCount).toBe(1);
    expect(res.weeks[0].firstEventDate).toBe('2026-12-02');

    expect(res.weeks[1].billCount).toBe(2);
    expect(res.weeks[1].totalAmount).toBeCloseTo(35.48, 2);
    expect(res.weeks[1].isHeaviest).toBe(true);
    expect(res.weeks[1].shareRatio).toBeCloseTo(1, 5);
    expect(res.heaviestWeek?.label).toBe('W2');

    expect(res.weeks[2].billCount).toBe(0);
    expect(res.weeks[2].firstEventDate).toBeNull();

    expect(res.weeks[3].rangeLabel).toBe('Dec 22–31');
    expect(res.weeks[3].totalAmount).toBeCloseTo(5, 2);
  });

  test('computeMonthlyWeekRhythm handles empty months safely', () => {
    const res = computeMonthlyWeekRhythm([], 2026, 1);
    expect(res.heaviestWeek).toBeNull();
    expect(res.trialEventCount).toBe(0);
    expect(res.weeks[3].rangeLabel).toBe('Feb 22–28');
  });
});
