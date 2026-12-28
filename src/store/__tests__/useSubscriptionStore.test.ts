/// <reference types="jest" />
import { SERVICE_TEMPLATES } from '../../data/templates';
import { convertCurrency, roundCurrencyAmount } from '../../lib/money';
import { useSubscriptionStore } from '../useSubscriptionStore';

jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

describe('useSubscriptionStore.addBulkFromTemplates', () => {
  beforeEach(() => {
    useSubscriptionStore.getState().resetAllData();
  });

  it('converts template default amounts when overriding currency', () => {
    const netflix = SERVICE_TEMPLATES.find((t) => t.id === 'netflix');
    expect(netflix).toBeDefined();
    const added = useSubscriptionStore.getState().addBulkFromTemplates([netflix!], 'PHP');
    expect(added).toBe(1);

    const sub = useSubscriptionStore.getState().subscriptions[0];
    expect(sub.currency).toBe('PHP');
    const expected = roundCurrencyAmount(
      convertCurrency(netflix!.defaultAmount, netflix!.defaultCurrency, 'PHP'),
      'PHP'
    );
    expect(sub.amount).toBe(expected);
    expect(sub.amount).toBeGreaterThan(500);
  });

  it('rounds zero-decimal currencies cleanly on override', () => {
    const netflix = SERVICE_TEMPLATES.find((t) => t.id === 'netflix');
    expect(netflix).toBeDefined();
    useSubscriptionStore.getState().addBulkFromTemplates([netflix!], 'JPY');
    const sub = useSubscriptionStore.getState().subscriptions[0];
    expect(sub.currency).toBe('JPY');
    expect(Number.isInteger(sub.amount)).toBe(true);
  });

  it('preserves default template currency and amount when no override is given', () => {
    const netflix = SERVICE_TEMPLATES.find((t) => t.id === 'netflix');
    expect(netflix).toBeDefined();
    useSubscriptionStore.getState().addBulkFromTemplates([netflix!]);
    const sub = useSubscriptionStore.getState().subscriptions[0];
    expect(sub.currency).toBe(netflix!.defaultCurrency);
    expect(sub.amount).toBe(netflix!.defaultAmount);
  });
});
