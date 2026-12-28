/// <reference types="jest" />
import { parseBackupJson, serializeBackup } from '../backup';
import type { Subscription } from '../../types/subscription';

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 'sub_1',
    templateId: 'netflix',
    name: 'Netflix',
    amount: 901.52,
    currency: 'PHP',
    cycleUnit: 'month',
    cycleCount: 1,
    nextBillingDate: '2026-12-28',
    categoryId: 'entertainment',
    paymentMethod: 'GCash',
    reminderDaysBefore: 3,
    isTrial: false,
    status: 'active',
    color: '#E50914',
    iconText: 'N',
    priceHistory: [{ id: 'ph_1', amount: 901.52, currency: 'PHP', changedAt: '2026-12-01' }],
    usageCheckins: [{ id: 'uc_1', checkedInAt: '2026-12-20' }],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-20T00:00:00Z',
    ...overrides,
  };
}

describe('JSON backup serialize & parse', () => {
  it('round-trips a valid Subtrak backup cleanly', () => {
    const active = makeSub();
    const cancelled = makeSub({
      id: 'sub_2',
      name: 'Gym',
      status: 'cancelled',
      cancelledAt: '2026-12-10',
    });
    const raw = serializeBackup({
      homeCurrency: 'PHP',
      paymentMethods: ['GCash', 'Visa'],
      subscriptions: [active, cancelled],
      exportedAt: '2026-12-29T00:00:00Z',
    });

    const parsed = parseBackupJson(raw, 'USD', '2026-12-29');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.homeCurrency).toBe('PHP');
    expect(parsed.backup.paymentMethods).toEqual(['GCash', 'Visa']);
    expect(parsed.backup.activeCount).toBe(1);
    expect(parsed.backup.cancelledCount).toBe(1);
    expect(parsed.backup.skippedCount).toBe(0);
    expect(parsed.backup.subscriptions[0].name).toBe('Netflix');
    expect(parsed.backup.subscriptions[1].status).toBe('cancelled');
  });

  it('rejects empty, malformed, foreign, and corrupt payloads', () => {
    expect(parseBackupJson('').ok).toBe(false);
    expect(parseBackupJson('not json').ok).toBe(false);
    expect(parseBackupJson('[]').ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ app: 'OtherApp', subscriptions: [] })).ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ app: 'Subtrak' })).ok).toBe(false);
    expect(
      parseBackupJson(
        JSON.stringify({
          app: 'Subtrak',
          subscriptions: [{ name: '', amount: -5 }],
        })
      ).ok
    ).toBe(false);
  });

  it('sanitizes legacy backups without paymentMethods, skips invalid rows, and deduplicates IDs', () => {
    const raw = JSON.stringify({
      app: 'Subtrak',
      homeCurrency: 'USD',
      subscriptions: [
        { id: 'dup', name: 'Spotify', amount: 11.99, currency: 'USD', nextBillingDate: '2027-01-05' },
        { id: 'dup', name: 'iCloud+', amount: 2.99, currency: 'USD', nextBillingDate: '2027-01-12' },
        { name: '', amount: 10 },
      ],
    });
    const parsed = parseBackupJson(raw, 'PHP', '2026-12-29');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.subscriptions).toHaveLength(2);
    expect(parsed.backup.skippedCount).toBe(1);
    expect(parsed.backup.subscriptions[0].id).not.toBe(parsed.backup.subscriptions[1].id);
    expect(parsed.backup.paymentMethods).toBeUndefined();
    expect(parsed.backup.subscriptions[0].priceHistory).toHaveLength(1);
  });

  it('rejects non-http cancel URLs and falls back to safe defaults', () => {
    const raw = JSON.stringify({
      app: 'Subtrak',
      subscriptions: [
        {
          name: 'Custom App',
          amount: 5,
          currency: 'UNKNOWN',
          cycleUnit: 'weird',
          nextBillingDate: 'bad-date',
          cancelUrl: 'javascript:alert(1)',
        },
      ],
    });
    const parsed = parseBackupJson(raw, 'EUR', '2026-12-29');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const sub = parsed.backup.subscriptions[0];
    expect(sub.currency).toBe('EUR');
    expect(sub.cycleUnit).toBe('month');
    expect(sub.nextBillingDate).toBe('2026-12-29');
    expect(sub.cancelUrl).toBeUndefined();
  });

  it('rejects null, empty, and boolean amounts instead of coercing them to 0', () => {
    const raw = JSON.stringify({
      app: 'Subtrak',
      subscriptions: [
        { name: 'NullAmt', amount: null, reminderDaysBefore: null },
        { name: 'EmptyAmt', amount: '' },
        { name: 'SpaceAmt', amount: '   ' },
        { name: 'BoolAmt', amount: false },
        { name: 'ValidFree', amount: 0, reminderDaysBefore: null },
      ],
    });
    const parsed = parseBackupJson(raw, 'USD', '2026-12-29');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.subscriptions).toHaveLength(1);
    expect(parsed.backup.skippedCount).toBe(4);
    expect(parsed.backup.subscriptions[0].name).toBe('ValidFree');
    expect(parsed.backup.subscriptions[0].amount).toBe(0);
    // null reminderDaysBefore falls back to default 3 rather than coercing to 0
    expect(parsed.backup.subscriptions[0].reminderDaysBefore).toBe(3);
  });
});
