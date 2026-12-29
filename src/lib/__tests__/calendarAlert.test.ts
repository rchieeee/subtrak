/// <reference types="jest" />
import { buildRenewalIcs, buildYearIcs } from '../calendarAlert';
import type { Subscription } from '../../types/subscription';

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 'sub_test',
    name: 'ChatGPT Plus',
    amount: 20,
    currency: 'USD',
    cycleUnit: 'month',
    cycleCount: 1,
    nextBillingDate: '2026-12-15',
    categoryId: 'ai_productivity',
    paymentMethod: 'Visa',
    reminderDaysBefore: 3,
    isTrial: true,
    trialEndsAt: '2026-12-15',
    status: 'active',
    color: '#10B981',
    iconText: 'GP',
    cancelUrl: 'https://chatgpt.com/#settings/Subscription',
    priceHistory: [],
    usageCheckins: [],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('buildRenewalIcs', () => {
  it('builds a valid VCALENDAR VEVENT with all-day date and VALARM lead time', () => {
    const ics = buildRenewalIcs(makeSub(), '2026-12-15', '$20.00');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261215');
    expect(ics).toContain('DTEND;VALUE=DATE:20261216');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:-P3D');
    expect(ics).toContain('Cancel or review trial');
  });

  it('uses renewal summary for non-trial plans and clamps lead days >= 1', () => {
    const ics = buildRenewalIcs(
      makeSub({ name: 'Netflix', isTrial: false, reminderDaysBefore: 0 }),
      '2026-12-31',
      '$15.49'
    );
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(ics).toContain('TRIGGER:-P1D');
    expect(ics).toContain('Upcoming renewal');
    expect(ics).toContain('Netflix');
  });

  it('includes cancel URL inside DESCRIPTION and RFC 5545 URL property (http/https only)', () => {
    const ics = buildRenewalIcs(makeSub(), '2026-12-15', '$20.00');
    expect(ics).toContain('URL:https://chatgpt.com/#settings/Subscription');
    const unsafe = buildRenewalIcs(makeSub({ cancelUrl: 'javascript:alert(1)' }), '2026-12-15', '$20.00');
    expect(unsafe).not.toContain('URL:javascript:');
  });

  it('treats a converted/expired trial renewal after trialEndsAt as a normal renewal', () => {
    const converted = makeSub({
      isTrial: true,
      trialEndsAt: '2026-12-15',
      nextBillingDate: '2026-12-15',
    });
    const ics = buildRenewalIcs(converted, '2027-01-15', '$20.00');
    expect(ics).toContain('Upcoming renewal');
    expect(ics).toContain('renews soon');
    expect(ics).not.toContain('Cancel or review trial');
    expect(ics).not.toContain('trial ends soon');
  });
});

describe('buildYearIcs', () => {
  it('puts every charge of the next year in one file, with two reminders each', () => {
    const sub = makeSub({
      isTrial: false,
      trialEndsAt: undefined,
      nextBillingDate: '2026-12-20',
      reminderDaysBefore: 2,
    });
    const { content, count } = buildYearIcs([sub], 'USD', '2026-12-15');
    expect(count).toBe(12);
    expect(content.match(/BEGIN:VEVENT/g)).toHaveLength(12);
    expect(content.match(/BEGIN:VALARM/g)).toHaveLength(24);
    expect(content).toContain('TRIGGER:-P2D');
    expect(content).toContain('TRIGGER:PT9H');
    expect(content).toContain('DTSTART;VALUE=DATE:20261220');
    expect(content).toContain('DTSTART;VALUE=DATE:20271120');
    expect(content).not.toContain('DTSTART;VALUE=DATE:20271220');
    expect(content).toContain('UID:subtrak-sub_test-20261220@subtrak.app');
  });

  it('names a trial’s end as such and skips cancelled plans', () => {
    const trial = makeSub({ id: 't', trialEndsAt: '2026-12-18', nextBillingDate: '2026-12-18' });
    const gone = makeSub({ id: 'g', isTrial: false, status: 'cancelled' });
    const { content } = buildYearIcs([trial, gone], 'USD', '2026-12-15');
    expect(content).toContain('SUMMARY:ChatGPT Plus trial ends');
    expect(content).not.toContain('subtrak-g-');
  });
});
