/// <reference types="jest" />
import { formatOrderCode, makeOrderCode, makeOrderTail, parseOrderCode } from '../orderCode';
import { formatPeso, getOfferPrice } from '../pricing';

describe('order codes', () => {
  it('names the plan and amount, with four unambiguous characters', () => {
    const code = makeOrderCode('plus', 29);
    expect(code).toMatch(/^PLUS-29-[A-HJ-NP-Z2-9]{4}$/);
    expect(makeOrderTail(() => 0)).toBe('AAAA');
    expect(makeOrderTail(() => 0.9999)).toBe('9999');
    expect(formatOrderCode('pro', 59.4, 'K7Q2')).toBe('PRO-59-K7Q2');
  });

  it('finds a code anywhere in a pasted message, in any case', () => {
    const message = 'Hi! I paid ₱29 for my first month of Subtrak Plus.\nOrder: plus-29-k7q2\nThanks';
    expect(parseOrderCode(message)).toEqual({ plan: 'plus', amount: 29, code: 'PLUS-29-K7Q2' });
    expect(parseOrderCode('Order PRO-99-ABCD')).toEqual({ plan: 'pro', amount: 99, code: 'PRO-99-ABCD' });
  });

  it('ignores text without a real code', () => {
    expect(parseOrderCode('I paid for Plus')).toBeNull();
    expect(parseOrderCode('PLUS-29-K7O2')).toBeNull(); // O is never used
    expect(parseOrderCode('GOLD-29-K7Q2')).toBeNull();
  });
});

describe('pricing', () => {
  it('rounds the launch offer to whole pesos', () => {
    expect(getOfferPrice(49, 40)).toBe(29);
    expect(getOfferPrice(99, 40)).toBe(59);
    expect(formatPeso(1499)).toBe('₱1,499');
  });
});
