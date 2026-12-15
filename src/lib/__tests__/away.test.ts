/// <reference types="jest" />
import { getChargesBetween } from '../away';
import type { Subscription } from '../../types/subscription';

function makeSub(overrides: Partial<Subscription>): Subscription {
  return {
    id: 'x',
    name: 'Netflix',
    amount: 10,
    currency: 'USD',
    cycleUnit: 'month',
    cycleCount: 1,
    nextBillingDate: '2027-01-05',
    categoryId: 'entertainment',
    paymentMethod: 'Visa',
    reminderDaysBefore: 3,
    isTrial: false,
    status: 'active',
    color: '#000000',
    iconText: 'NF',
    priceHistory: [],
    usageCheckins: [],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('Away mode', () => {
  const subs = [
    makeSub({ id: 'a', name: 'Netflix', nextBillingDate: '2026-12-20' }),
    makeSub({ id: 'b', name: 'Spotify', amount: 5, nextBillingDate: '2027-01-02' }),
    makeSub({ id: 'c', name: 'Trial', amount: 20, isTrial: true, trialEndsAt: '2027-01-10', nextBillingDate: '2027-01-10' }),
    makeSub({ id: 'd', name: 'Old', status: 'cancelled', nextBillingDate: '2026-12-25' }),
  ];

  it('lists every charge in the trip, both days included, across months', () => {
    const away = getChargesBetween(subs, '2026-12-20', '2027-01-20', 'USD');
    expect(away.events.map((e) => `${e.subscription.name} ${e.date}`)).toEqual([
      'Netflix 2026-12-20',
      'Spotify 2027-01-02',
      'Trial 2027-01-10',
      'Netflix 2027-01-20',
    ]);
    expect(away.total).toBe(45);
  });

  it('flags trials that turn paid while you are gone, and skips cancelled plans', () => {
    const away = getChargesBetween(subs, '2026-12-21', '2027-01-15', 'USD');
    expect(away.trialEnds.map((e) => e.subscription.name)).toEqual(['Trial']);
    expect(away.events.some((e) => e.subscription.name === 'Old')).toBe(false);
  });

  it('returns nothing for a backwards range', () => {
    expect(getChargesBetween(subs, '2027-01-20', '2026-12-20', 'USD').events).toEqual([]);
  });
});
