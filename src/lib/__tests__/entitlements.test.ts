/// <reference types="jest" />
import {
  canAddActiveSubscription,
  FREE_ACTIVE_LIMIT,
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

  it('only lists planned features that the free app does not already have', () => {
    const text = PRO_FEATURES.map((f) => `${f.title} ${f.description}`).join(' ');
    // Worth-it scores, price history and JSON backup ship in the free app.
    expect(text).not.toMatch(/worth.it|price history|json/i);
  });
});
