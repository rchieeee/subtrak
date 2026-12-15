/// <reference types="jest" />
import nacl from 'tweetnacl';
import {
  canAddActiveSubscription,
  FREE_ACTIVE_LIMIT,
  getLimitReachedMessage,
  getPlanStatus,
  isFirstPurchase,
  LIMIT_REACHED_MESSAGE,
  PLAN_FEATURES,
} from '../entitlements';
import { makeLicenseKey } from '../license';
import type { Entitlement, PlanLicense } from '../../types/subscription';

const FREE: Entitlement = { plan: 'free', expiresAt: null };
const pair = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(3));
const CONFIG = {
  licensePublicKey: Buffer.from(pair.publicKey).toString('base64'),
  revokedSerials: [] as string[],
};

function entitlementFor(tier: 'plus' | 'pro', validUntil: string): Entitlement {
  const key = makeLicenseKey(pair.secretKey, {
    tier,
    serial: Uint8Array.from([1, 2, 3, tier === 'plus' ? 4 : 5]),
    issuedOn: '2026-12-15',
    validUntil,
  });
  const license: PlanLicense = {
    key,
    serial: tier === 'plus' ? '01020304' : '01020305',
    tier,
    validUntil,
    activatedAt: '2026-12-15T00:00:00Z',
  };
  return { plan: tier, expiresAt: validUntil, license };
}

describe('plan status', () => {
  it('blocks the free plan at the limit and allows it below', () => {
    expect(canAddActiveSubscription(FREE_ACTIVE_LIMIT - 1, FREE)).toBe(true);
    expect(canAddActiveSubscription(FREE_ACTIVE_LIMIT, FREE)).toBe(false);
  });

  it('gives Plus or Pro through the key’s last day, with days left', () => {
    const plus = entitlementFor('plus', '2027-01-14');
    expect(getPlanStatus(plus, '2026-12-15', CONFIG)).toEqual({
      plan: 'plus',
      validUntil: '2027-01-14',
      daysLeft: 30,
      source: 'key',
    });
    expect(getPlanStatus(plus, '2027-01-14', CONFIG)).toMatchObject({ plan: 'plus', daysLeft: 0 });
    expect(getPlanStatus(entitlementFor('pro', '2027-01-14'), '2026-12-20', CONFIG).plan).toBe('pro');
  });

  it('falls back to Free the day after the key ends, and says which plan ended', () => {
    const plus = entitlementFor('plus', '2027-01-14');
    expect(getPlanStatus(plus, '2027-01-15', CONFIG)).toEqual({
      plan: 'free',
      ended: { plan: 'plus', on: '2027-01-14' },
    });
  });

  it('ignores a hand-edited plan, a forged key and a revoked key', () => {
    const pro = entitlementFor('pro', '2027-01-14');
    const today = '2026-12-20';
    expect(getPlanStatus({ plan: 'pro', expiresAt: '2099-01-01' }, today, CONFIG).plan).toBe('free');
    const forged = { ...pro, license: { ...pro.license!, key: pro.license!.key.slice(0, -3) + 'AAA' } };
    expect(getPlanStatus(forged, today, CONFIG).plan).toBe('free');
    expect(getPlanStatus(pro, today, { ...CONFIG, revokedSerials: ['01020305'] }).plan).toBe('free');
  });

  it('counts someone who has had a key as a returning buyer', () => {
    expect(isFirstPurchase(FREE)).toBe(true);
    expect(isFirstPurchase(entitlementFor('plus', '2027-01-14'))).toBe(false);
  });
});

describe('limit message and plan features', () => {
  it('tells a blocked person what they can do today, without promising a sale', () => {
    expect(LIMIT_REACHED_MESSAGE).toContain(String(FREE_ACTIVE_LIMIT));
    expect(LIMIT_REACHED_MESSAGE).toMatch(/mark one .* as cancelled/i);
    expect(LIMIT_REACHED_MESSAGE).not.toMatch(/\$|reserve|early.bird/i);
  });

  it('points a blocked person at Plus only once it is on sale', () => {
    for (const onSale of [true, false]) {
      expect(getLimitReachedMessage(onSale)).toMatch(/mark one .* as cancelled/i);
    }
    expect(getLimitReachedMessage(true)).toMatch(/plus tracks as many/i);
    expect(getLimitReachedMessage(false)).toMatch(/isn.t available/i);
  });

  it('sells only built features, and nothing the free plan already does', () => {
    const paid = [...PLAN_FEATURES.plus, ...PLAN_FEATURES.pro].map((f) => f.title).join(' ');
    // Cancel steps, worth-it scores, price history and backups ship in Free.
    expect(paid).not.toMatch(/cancel steps|worth.it|price history|backup|sync|shared/i);
  });
});

describe('plan from the account', () => {
  const grant = (plan: 'plus' | 'pro', validUntil: string) => ({
    grant: { plan, validUntil },
    ended: null,
    paidBefore: true,
  });

  it('counts the account plan only while accounts are on', () => {
    const entitlement: Entitlement = { ...FREE, server: grant('plus', '2027-01-14') };
    expect(getPlanStatus(entitlement, '2026-12-20', CONFIG, true)).toMatchObject({
      plan: 'plus',
      validUntil: '2027-01-14',
      source: 'account',
    });
    expect(getPlanStatus(entitlement, '2026-12-20', CONFIG, false).plan).toBe('free');
  });

  it('takes the better of the key and the account', () => {
    const plusKey = entitlementFor('plus', '2027-02-01');
    const withProAccount: Entitlement = { ...plusKey, server: grant('pro', '2027-01-14') };
    expect(getPlanStatus(withProAccount, '2026-12-20', CONFIG, true)).toMatchObject({ plan: 'pro', source: 'account' });
    const withPlusAccount: Entitlement = { ...plusKey, server: grant('plus', '2027-01-14') };
    expect(getPlanStatus(withPlusAccount, '2026-12-20', CONFIG, true)).toMatchObject({
      plan: 'plus',
      validUntil: '2027-02-01',
      source: 'key',
    });
  });

  it('says when the account plan ended', () => {
    const entitlement: Entitlement = { ...FREE, server: grant('pro', '2027-01-14') };
    expect(getPlanStatus(entitlement, '2027-01-15', CONFIG, true)).toEqual({
      plan: 'free',
      ended: { plan: 'pro', on: '2027-01-14' },
    });
  });

  it('ends the launch offer after a payment through the account', () => {
    const entitlement: Entitlement = { ...FREE, server: { grant: null, ended: null, paidBefore: true } };
    expect(isFirstPurchase(entitlement, true)).toBe(false);
    expect(isFirstPurchase(entitlement, false)).toBe(true);
    expect(isFirstPurchase(FREE, true)).toBe(true);
  });
});
