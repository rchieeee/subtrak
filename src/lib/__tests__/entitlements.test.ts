/// <reference types="jest" />
import {
  canAddActiveSubscription,
  FREE_ACTIVE_LIMIT,
  getLimitReachedMessage,
  getProIncluded,
  isPro,
  LIMIT_REACHED_MESSAGE,
  PRO_FEATURES,
} from '../entitlements';
import type { Entitlement } from '../../types/subscription';

const FREE: Entitlement = { plan: 'free', expiresAt: null };

describe('entitlements', () => {
  it('blocks the free plan at the limit and allows it below', () => {
    expect(canAddActiveSubscription(FREE_ACTIVE_LIMIT - 1, FREE)).toBe(true);
    expect(canAddActiveSubscription(FREE_ACTIVE_LIMIT, FREE)).toBe(false);
  });

  it('treats an expired Pro entitlement as free', () => {
    const expired: Entitlement = { plan: 'pro', expiresAt: '2000-01-01T00:00:00Z' };
    expect(isPro(expired)).toBe(false);
    expect(canAddActiveSubscription(FREE_ACTIVE_LIMIT, expired)).toBe(false);
  });

  it('tells a blocked person what they can do today, without promising a sale', () => {
    expect(LIMIT_REACHED_MESSAGE).toContain(String(FREE_ACTIVE_LIMIT));
    expect(LIMIT_REACHED_MESSAGE).toMatch(/mark one .* as cancelled/i);
    expect(LIMIT_REACHED_MESSAGE).not.toMatch(/\$|reserve|early.bird/i);
  });

  it('never lets a sandbox key unlock a live build, or the other way round', () => {
    const license = {
      key: 'K',
      activationId: 'a',
      environment: 'sandbox' as const,
      activatedAt: '2026-12-15T00:00:00Z',
      lastCheckedAt: '2026-12-15T00:00:00Z',
    };
    const pro: Entitlement = { plan: 'pro', expiresAt: null, license };
    expect(isPro(pro, 'sandbox')).toBe(true);
    expect(isPro(pro, 'production')).toBe(false);
  });

  it('points a blocked person at Pro only once Pro is on sale', () => {
    for (const onSale of [true, false]) {
      const message = getLimitReachedMessage(onSale);
      expect(message).toMatch(/mark one .* as cancelled/i);
      expect(message).not.toMatch(/\$|reserve|early.bird/i);
    }
    expect(getLimitReachedMessage(true)).toMatch(/get pro/i);
    expect(getLimitReachedMessage(false)).toMatch(/isn.t available/i);
  });

  it('lists only what Pro does today on the purchase sheet', () => {
    const included = getProIncluded(3);
    expect(included.map((f) => f.title)).toEqual([
      `More than ${FREE_ACTIVE_LIMIT} subscriptions`,
      'Up to 3 devices',
    ]);
    expect(getProIncluded(1)[1].title).toBe('One device');
    const text = included.map((f) => `${f.title} ${f.description}`).join(' ');
    expect(text).not.toMatch(/sync|shared|reminder/i);
  });

  it('only lists planned features that the free app does not already have', () => {
    const text = PRO_FEATURES.map((f) => `${f.title} ${f.description}`).join(' ');
    // Worth-it scores, price history and JSON backup ship in the free app.
    expect(text).not.toMatch(/worth.it|price history|json/i);
  });
});
