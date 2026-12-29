/// <reference types="jest" />
import type { PaymentConfig } from '../../config/payments';
import type { AdminOverviewSnapshot, AdminSettings } from '../backend/types';
import {
  adminPricesMatchConfig,
  filterAdminAccounts,
  filterCheckedPayments,
  paymentConfigToAdminPrices,
  summarizeAdminOverview,
  validateAdminPriceDraft,
} from '../adminHelpers';

const BASE_CONFIG: PaymentConfig = {
  payeeName: 'AR***E B.',
  monthlyPrice: { plus: 49, pro: 99 },
  launchOffer: {
    percentOff: 40,
    startsOn: '',
    endsOn: '',
    permitNumber: '',
  },
  receiptUrl: '',
  receiptChannel: '',
  licensePublicKey: 'pub',
  revokedSerials: [],
};

const BASE_SETTINGS: AdminSettings = {
  plus_monthly: 49,
  pro_monthly: 99,
  offer_percent: 40,
  offer_starts: null,
  offer_ends: null,
  time_zone: 'Asia/Manila',
  updated_at: '2026-12-29T00:00:00Z',
};

const SAMPLE_OVERVIEW: AdminOverviewSnapshot = {
  payments: [
    {
      id: 'p1',
      plan: 'plus',
      amount: 49,
      reference: '1234567890',
      status: 'pending',
      createdAt: '2026-12-29T02:00:00Z',
      decidedAt: null,
      reason: null,
      validUntil: null,
      email: 'ana@example.com',
      firstMonth: false,
    },
    {
      id: 'p2',
      plan: 'pro',
      amount: 59,
      reference: '9988776655',
      status: 'approved',
      createdAt: '2026-12-28T02:00:00Z',
      decidedAt: '2026-12-28T03:00:00Z',
      reason: null,
      validUntil: '2027-01-27',
      email: 'ben@example.com',
      firstMonth: true,
    },
    {
      id: 'p3',
      plan: 'plus',
      amount: 49,
      reference: '5555555555',
      status: 'rejected',
      createdAt: '2026-12-27T02:00:00Z',
      decidedAt: '2026-12-27T04:00:00Z',
      reason: 'We couldn’t find this payment in GCash.',
      validUntil: null,
      email: 'carlo@example.com',
      firstMonth: false,
    },
  ],
  accounts: [
    {
      email: 'ben@example.com',
      createdAt: '2026-12-20T00:00:00Z',
      grant: { plan: 'pro', validUntil: '2027-01-27' },
      listSavedAt: '2026-12-29T01:00:00Z',
    },
    {
      email: 'ana@example.com',
      createdAt: '2026-12-21T00:00:00Z',
      grant: null,
      listSavedAt: null,
    },
  ],
  settings: BASE_SETTINGS,
};

describe('adminHelpers', () => {
  it('summarizes pending, approved, rejected, accounts, and revenue', () => {
    expect(summarizeAdminOverview(SAMPLE_OVERVIEW)).toEqual({
      pendingCount: 1,
      approvedCount: 1,
      rejectedCount: 1,
      paidBuyersCount: 1,
      totalAccounts: 2,
      approvedRevenuePhp: 59,
    });
  });

  it('detects price and launch offer match vs drift', () => {
    expect(adminPricesMatchConfig(BASE_SETTINGS, BASE_CONFIG)).toBe(true);
    expect(adminPricesMatchConfig({ ...BASE_SETTINGS, offer_percent: 0 }, BASE_CONFIG)).toBe(true);
    expect(adminPricesMatchConfig({ ...BASE_SETTINGS, plus_monthly: 0 }, BASE_CONFIG)).toBe(false);
    expect(adminPricesMatchConfig(null, BASE_CONFIG)).toBe(false);

    const withOffer: PaymentConfig = {
      ...BASE_CONFIG,
      launchOffer: { percentOff: 40, startsOn: '2027-01-01', endsOn: '2027-01-15', permitNumber: '' },
    };
    expect(adminPricesMatchConfig(BASE_SETTINGS, withOffer)).toBe(false);
    expect(
      adminPricesMatchConfig(
        { ...BASE_SETTINGS, offer_percent: 40, offer_starts: '2027-01-01', offer_ends: '2027-01-15' },
        withOffer
      )
    ).toBe(true);
    expect(
      adminPricesMatchConfig(
        { ...BASE_SETTINGS, offer_percent: 20, offer_starts: '2027-01-01', offer_ends: '2027-01-15' },
        withOffer
      )
    ).toBe(false);
  });

  it('converts PAYMENT_CONFIG into AdminPriceUpdate payload', () => {
    expect(paymentConfigToAdminPrices(BASE_CONFIG)).toEqual({
      plusMonthly: 49,
      proMonthly: 99,
      offerPercent: 40,
      offerStarts: null,
      offerEnds: null,
    });
  });

  it('filters checked payments excluding pending rows', () => {
    expect(filterCheckedPayments(SAMPLE_OVERVIEW.payments, 'all', '')).toHaveLength(2);
    expect(filterCheckedPayments(SAMPLE_OVERVIEW.payments, 'approved', '')).toHaveLength(1);
    expect(filterCheckedPayments(SAMPLE_OVERVIEW.payments, 'rejected', '5555')).toHaveLength(1);
    expect(filterCheckedPayments(SAMPLE_OVERVIEW.payments, 'all', 'ben@')).toHaveLength(1);
  });

  it('filters accounts by plan status and search query', () => {
    expect(filterAdminAccounts(SAMPLE_OVERVIEW.accounts, 'all', '')).toHaveLength(2);
    expect(filterAdminAccounts(SAMPLE_OVERVIEW.accounts, 'paid', '')).toHaveLength(1);
    expect(filterAdminAccounts(SAMPLE_OVERVIEW.accounts, 'free', '')).toHaveLength(1);
    expect(filterAdminAccounts(SAMPLE_OVERVIEW.accounts, 'all', 'ANA')).toHaveLength(1);
  });

  it('validates price drafts strictly against database bounds', () => {
    expect(
      validateAdminPriceDraft({
        plus: '49',
        pro: '99',
        offerEnabled: false,
        offerPercent: '40',
        offerStarts: '',
        offerEnds: '',
      })
    ).toEqual({
      values: {
        plusMonthly: 49,
        proMonthly: 99,
        offerPercent: 0,
        offerStarts: null,
        offerEnds: null,
      },
    });

    expect(
      validateAdminPriceDraft({
        plus: '49.5',
        pro: '99',
        offerEnabled: false,
        offerPercent: '0',
        offerStarts: '',
        offerEnds: '',
      }).error
    ).toMatch(/Plus price/);

    expect(
      validateAdminPriceDraft({
        plus: '49',
        pro: '99',
        offerEnabled: true,
        offerPercent: '95',
        offerStarts: '2027-01-01',
        offerEnds: '2027-01-15',
      }).error
    ).toMatch(/1% and 90%/);

    expect(
      validateAdminPriceDraft({
        plus: '49',
        pro: '99',
        offerEnabled: true,
        offerPercent: '40',
        offerStarts: '2027-01-20',
        offerEnds: '2027-01-15',
      }).error
    ).toMatch(/on or after/);

    expect(
      validateAdminPriceDraft({
        plus: '49',
        pro: '99',
        offerEnabled: true,
        offerPercent: '40',
        offerStarts: '2027-01-05',
        offerEnds: '2027-01-19',
      })
    ).toEqual({
      values: {
        plusMonthly: 49,
        proMonthly: 99,
        offerPercent: 40,
        offerStarts: '2027-01-05',
        offerEnds: '2027-01-19',
      },
    });
  });
});
