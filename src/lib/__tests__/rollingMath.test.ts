/// <reference types="jest" />
import {
  formatSlotCapacity,
  getNumericDirection,
  tokenizeFormattedValue,
} from '../rollingMath';

describe('tokenizeFormattedValue', () => {
  it('assigns right-aligned digit slot keys so 99 -> 100 keeps lower digit keys stable', () => {
    const t99 = tokenizeFormattedValue('$99');
    const t100 = tokenizeFormattedValue('$100');

    expect(t99).toEqual([
      { key: 'pre-0', char: '$', isDigit: false },
      { key: 'd-1', char: '9', isDigit: true },
      { key: 'd-0', char: '9', isDigit: true },
    ]);

    expect(t100).toEqual([
      { key: 'pre-0', char: '$', isDigit: false },
      { key: 'd-2', char: '1', isDigit: true },
      { key: 'd-1', char: '0', isDigit: true },
      { key: 'd-0', char: '0', isDigit: true },
    ]);
  });

  it('keeps currency prefixes, separators, decimals, and suffixes anchored', () => {
    const tokens = tokenizeFormattedValue('+$1,240.50');
    expect(tokens[0]).toEqual({ key: 'pre-0', char: '+', isDigit: false });
    expect(tokens[1]).toEqual({ key: 'pre-1', char: '$', isDigit: false });
    expect(tokens.find((t) => t.char === ',')?.isDigit).toBe(false);
    expect(tokens.find((t) => t.char === '.')?.isDigit).toBe(false);
    expect(tokens.filter((t) => t.isDigit).map((t) => t.char).join('')).toBe(
      '124050'
    );
  });

  it('handles non-numeric fallback text cleanly', () => {
    const tokens = tokenizeFormattedValue('—');
    expect(tokens).toEqual([{ key: 'txt-0', char: '—', isDigit: false }]);
  });
});

describe('getNumericDirection', () => {
  it('returns +1 on increase, -1 on decrease, and 0 on equality or NaN', () => {
    expect(getNumericDirection(99, 100)).toBe(1);
    expect(getNumericDirection(100, 40.47)).toBe(-1);
    expect(getNumericDirection(15.49, 15.49)).toBe(0);
    expect(getNumericDirection(Number.NaN, 10)).toBe(0);
  });
});

describe('formatSlotCapacity', () => {
  it('categorizes calm, warn (>=80%), and full (>=100%) states accurately', () => {
    expect(formatSlotCapacity(5, 10)).toEqual({ ratio: 0.5, tone: 'calm' });
    expect(formatSlotCapacity(8, 10)).toEqual({ ratio: 0.8, tone: 'warn' });
    expect(formatSlotCapacity(10, 10)).toEqual({ ratio: 1, tone: 'full' });
    expect(formatSlotCapacity(12, 10)).toEqual({ ratio: 1, tone: 'full' });
  });
});
