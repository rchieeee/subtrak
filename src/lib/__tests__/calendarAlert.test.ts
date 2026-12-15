/// <reference types="jest" />
import { buildRenewalIcs } from '../calendarAlert';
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

  it('includes cancel URL inside DESCRIPTION', () => {
    const ics = buildRenewalIcs(makeSub(), '2026-12-15', '$20.00');
    expect(ics).toContain('https://chatgpt.com/#settings/Subscription');
  });
});
