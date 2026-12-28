/// <reference types="jest" />
import { buildSubscriptionsCsv, csvCell } from '../exportCsv';
import type { Subscription } from '../../types/subscription';

function makeSub(overrides: Partial<Subscription>): Subscription {
  return {
    id: 'x',
    name: 'Netflix',
    amount: 12,
    currency: 'USD',
    cycleUnit: 'year',
    cycleCount: 1,
    nextBillingDate: '2027-03-01',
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

describe('spreadsheet export', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Plain')).toBe('Plain');
    expect(csvCell('A, B')).toBe('"A, B"');
    expect(csvCell('Say "hi"')).toBe('"Say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('never lets a spreadsheet run typed text as a formula', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell(-5, { text: false })).toBe('-5');
  });

  it('writes one row per plan with the monthly cost of active ones', () => {
    const csv = buildSubscriptionsCsv(
      [
        makeSub({ name: 'Zoom' }),
        makeSub({ name: 'Adobe, CC', status: 'cancelled', cancelledAt: '2026-11-02' }),
      ],
      'USD',
      '2026-12-15'
    );
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe(
      'Name,Status,Price,Currency,Billing,Next charge,Monthly cost (USD),Category,Payment method,Trial ends,Cancelled on,Notes'
    );
    expect(lines[1]).toBe('"Adobe, CC",Cancelled,12,USD,Yearly,,,Streaming & TV,Visa,,2026-11-02,');
    expect(lines[2]).toBe('Zoom,Active,12,USD,Yearly,2027-03-01,1.00,Streaming & TV,Visa,,,');
  });

  it('only writes Trial ends for active trials, not expired converted ones', () => {
    const csv = buildSubscriptionsCsv(
      [
        makeSub({
          name: 'Active Trial',
          isTrial: true,
          trialEndsAt: '2026-12-20',
          nextBillingDate: '2026-12-20',
        }),
        makeSub({
          name: 'Old Trial',
          isTrial: true,
          trialEndsAt: '2026-11-01',
          nextBillingDate: '2026-11-01',
        }),
      ],
      'USD',
      '2026-12-15'
    );
    const lines = csv.trim().split('\r\n');
    expect(lines[1]).toContain(',2026-12-20,,');
    expect(lines[2]).toContain(',,,');
    expect(lines[2]).not.toContain('2026-11-01');
  });
});
