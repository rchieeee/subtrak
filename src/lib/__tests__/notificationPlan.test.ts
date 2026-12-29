/// <reference types="jest" />
import type { Subscription } from '../../types/subscription';
import {
  ACTION_OPEN_BILLING,
  buildRenewalNotificationPayloads,
  CATEGORY_BASIC,
  CATEGORY_WITH_BILLING,
  sanitizeBillingUrl,
} from '../notificationPlan';

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 'sub_1',
    name: 'Netflix',
    amount: 15.49,
    currency: 'USD',
    cycleUnit: 'month',
    cycleCount: 1,
    nextBillingDate: '2027-01-10',
    categoryId: 'entertainment',
    paymentMethod: 'Visa',
    reminderDaysBefore: 3,
    isTrial: false,
    status: 'active',
    color: '#E50914',
    iconText: 'N',
    cancelUrl: 'https://www.netflix.com/cancelplan',
    priceHistory: [],
    usageCheckins: [],
    createdAt: '2026-12-01',
    updatedAt: '2026-12-01',
    ...overrides,
  };
}

describe('sanitizeBillingUrl', () => {
  it('allows https and http billing URLs only', () => {
    expect(sanitizeBillingUrl('https://www.netflix.com/cancelplan')).toBe(
      'https://www.netflix.com/cancelplan'
    );
    expect(sanitizeBillingUrl('http://billing.example.com/cancel')).toBe(
      'http://billing.example.com/cancel'
    );
    expect(sanitizeBillingUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeBillingUrl('file:///etc/passwd')).toBeNull();
    expect(sanitizeBillingUrl('not a url')).toBeNull();
    expect(sanitizeBillingUrl('')).toBeNull();
  });
});

describe('buildRenewalNotificationPayloads', () => {
  const today = '2027-01-01';
  const now = new Date(2027, 0, 1, 8, 0, 0);

  it('schedules a renewal alert reminderDaysBefore ahead with clickable billing link', () => {
    const payloads = buildRenewalNotificationPayloads([makeSub()], 'USD', today, now);
    expect(payloads).toHaveLength(1);
    expect(payloads[0]).toMatchObject({
      subId: 'sub_1',
      title: 'Netflix renews in 3 days',
      remindOnDate: '2027-01-07',
      effectiveDate: '2027-01-10',
      isTrialEnd: false,
      cancelUrl: 'https://www.netflix.com/cancelplan',
      categoryIdentifier: CATEGORY_WITH_BILLING,
    });
    expect(payloads[0].body).toContain('$15.49');
    expect(payloads[0].body).toContain('Open billing page');
    expect(payloads[0].fireAt.getHours()).toBe(9);
  });

  it('uses trial end date and trial copy when a free trial is active', () => {
    const trialSub = makeSub({
      id: 'sub_trial',
      name: 'ChatGPT Plus',
      amount: 20,
      isTrial: true,
      trialEndsAt: '2027-01-05',
      nextBillingDate: '2027-02-05',
      reminderDaysBefore: 2,
      cancelUrl: 'https://chatgpt.com/#settings/Subscription',
    });
    const payloads = buildRenewalNotificationPayloads([trialSub], 'USD', today, now);
    expect(payloads).toHaveLength(1);
    expect(payloads[0].title).toBe('ChatGPT Plus trial ends in 2 days');
    expect(payloads[0].remindOnDate).toBe('2027-01-03');
    expect(payloads[0].isTrialEnd).toBe(true);
    expect(payloads[0].cancelUrl).toBe('https://chatgpt.com/#settings/Subscription');
    expect(ACTION_OPEN_BILLING).toBe('open-billing');
  });

  it('falls back to charge-day 9:00 AM if lead reminder already passed, and skips cancelled plans', () => {
    const urgentSub = makeSub({
      id: 'sub_urgent',
      name: 'Spotify',
      nextBillingDate: '2027-01-02',
      reminderDaysBefore: 5,
      cancelUrl: undefined,
    });
    const cancelledSub = makeSub({
      id: 'sub_cancelled',
      status: 'cancelled',
      nextBillingDate: '2027-01-15',
    });
    const payloads = buildRenewalNotificationPayloads([urgentSub, cancelledSub], 'USD', today, now);
    expect(payloads).toHaveLength(1);
    expect(payloads[0]).toMatchObject({
      subId: 'sub_urgent',
      title: 'Spotify renews today',
      remindOnDate: '2027-01-02',
      cancelUrl: null,
      categoryIdentifier: CATEGORY_BASIC,
    });
  });
});
