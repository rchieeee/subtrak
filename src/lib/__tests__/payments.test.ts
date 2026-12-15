/// <reference types="jest" />
import type { PaymentConfig } from '../../config/payments';
import {
  describePlanPrice,
  getAmountDue,
  getLaunchOffer,
  getOfferPrice,
  getPlanPrice,
  isAnyPlanOnSale,
  isPlanOnSale,
} from '../payments';

const CONFIG: PaymentConfig = {
  payeeName: 'AR***E B.',
  monthlyPrice: { plus: 49, pro: 99 },
  launchOffer: { percentOff: 40, startsOn: '2027-01-01', endsOn: '2027-01-15', permitNumber: '' },
  receiptUrl: 'https://m.me/example',
  receiptChannel: 'Messenger',
  licensePublicKey: 'cHVibGlj',
  revokedSerials: [],
};

describe('what is on sale', () => {
  it('needs a price, a receipt channel and a public key', () => {
    expect(isPlanOnSale(CONFIG, 'plus')).toBe(true);
    expect(isPlanOnSale({ ...CONFIG, monthlyPrice: { plus: 0, pro: 99 } }, 'plus')).toBe(false);
    expect(isAnyPlanOnSale({ ...CONFIG, receiptUrl: ' ' })).toBe(false);
    expect(isAnyPlanOnSale({ ...CONFIG, licensePublicKey: '' })).toBe(false);
    // With accounts on, buyers send the reference number in the app instead of a receipt link.
    expect(isAnyPlanOnSale({ ...CONFIG, receiptUrl: '' }, true)).toBe(true);
    expect(isAnyPlanOnSale({ ...CONFIG, receiptUrl: '', licensePublicKey: '' }, true)).toBe(false);
  });
});

describe('launch offer', () => {
  it('runs only between its own dates, the same for everyone', () => {
    expect(getLaunchOffer(CONFIG.launchOffer, '2026-12-31')).toBeNull();
    expect(getLaunchOffer(CONFIG.launchOffer, '2027-01-01')).toMatchObject({ daysLeft: 14 });
    expect(getLaunchOffer(CONFIG.launchOffer, '2027-01-15')).toMatchObject({ daysLeft: 0 });
    expect(getLaunchOffer(CONFIG.launchOffer, '2027-01-16')).toBeNull();
  });

  it('stays off without real dates or with a silly percentage', () => {
    const offer = CONFIG.launchOffer;
    expect(getLaunchOffer({ ...offer, startsOn: '' }, '2027-01-05')).toBeNull();
    expect(getLaunchOffer({ ...offer, endsOn: '2027-02-30' }, '2027-01-05')).toBeNull();
    expect(getLaunchOffer({ ...offer, percentOff: 0 }, '2027-01-05')).toBeNull();
    expect(getLaunchOffer({ ...offer, percentOff: 100 }, '2027-01-05')).toBeNull();
  });

  it('takes 40% off in whole pesos: ₱49 → ₱29, ₱99 → ₱59', () => {
    expect(getOfferPrice(49, 40)).toBe(29);
    expect(getOfferPrice(99, 40)).toBe(59);
  });

  it('applies to a first purchase only, and says so in one sentence', () => {
    const first = getPlanPrice(CONFIG, 'plus', '2027-01-05', true);
    expect(first).toEqual({ monthly: 49, firstMonth: 29 });
    expect(describePlanPrice(first)).toBe('₱29 for the first month, then ₱49 a month');
    expect(getAmountDue(first)).toBe(29);

    const returning = getPlanPrice(CONFIG, 'pro', '2027-01-05', false);
    expect(returning).toEqual({ monthly: 99, firstMonth: null });
    expect(describePlanPrice(returning)).toBe('₱99 a month');
    expect(getAmountDue(returning)).toBe(99);
  });
});
