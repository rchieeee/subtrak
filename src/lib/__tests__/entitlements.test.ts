/// <reference types="jest" />
import {
  canAddActiveSubscription,
  FREE_ACTIVE_LIMIT,
  getLimitReachedMessage,
  isPro,
  LIMIT_REACHED_MESSAGE,
  PRO_FEATURES,
} from '../entitlements';
import nacl from 'tweetnacl';
import type { Entitlement } from '../../types/subscription';
import { makeLicenseKey } from '../license';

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

  it('turns Pro on only for a stored key that still passes its check', () => {
    const pair = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(3));
    const config = {
      licensePublicKey: Buffer.from(pair.publicKey).toString('base64'),
      revokedSerials: [] as string[],
    };
    const key = makeLicenseKey(pair.secretKey, {
      tier: 'pro',
      serial: Uint8Array.from([1, 2, 3, 4]),
      issuedAt: new Date('2026-12-15T00:00:00Z'),
    });
    const license = { key, serial: '01020304', tier: 'pro' as const, activatedAt: '2026-12-15T00:00:00Z' };
    const pro: Entitlement = { plan: 'pro', expiresAt: null, license };
    expect(isPro(pro, config)).toBe(true);
    // A hand-edited "pro" with no key, a forged key, or a revoked key is the free plan.
    expect(isPro({ plan: 'pro', expiresAt: null }, config)).toBe(false);
    expect(isPro({ ...pro, license: { ...license, key: key.slice(0, -3) + 'AAA' } }, config)).toBe(false);
    expect(isPro(pro, { ...config, revokedSerials: ['01020304'] })).toBe(false);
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

  it('only lists planned features that the free app does not already have', () => {
    const text = PRO_FEATURES.map((f) => `${f.title} ${f.description}`).join(' ');
    // Worth-it scores, price history and JSON backup ship in the free app.
    expect(text).not.toMatch(/worth.it|price history|json/i);
  });
});
