export interface FormattedToken {
  key: string;
  char: string;
  isDigit: boolean;
}

/**
 * Splits a formatted numeric string (e.g. "$1,240.50", "+$99") into tokens
 * with stable slot keys so prefix currency symbols and suffixes stay still
 * while digit slots roll cleanly when the number of digits changes (99 -> 100).
 */
export function tokenizeFormattedValue(formatted: string): FormattedToken[] {
  const chars = Array.from(formatted);
  const tokens: FormattedToken[] = [];

  // Identify contiguous numeric body (digits, separators like ',' and '.')
  let firstDigitIdx = -1;
  let lastDigitIdx = -1;
  for (let i = 0; i < chars.length; i += 1) {
    if (chars[i] >= '0' && chars[i] <= '9') {
      if (firstDigitIdx === -1) firstDigitIdx = i;
      lastDigitIdx = i;
    }
  }

  if (firstDigitIdx === -1) {
    return chars.map((char, idx) => ({
      key: `txt-${idx}`,
      char,
      isDigit: false,
    }));
  }

  // Right-align digit slots within the numeric span so 99 -> 100 adds at the left
  let digitFromRight = 0;
  const digitRightIndices = new Map<number, number>();
  for (let i = lastDigitIdx; i >= firstDigitIdx; i -= 1) {
    if (chars[i] >= '0' && chars[i] <= '9') {
      digitRightIndices.set(i, digitFromRight);
      digitFromRight += 1;
    }
  }

  let sepIdx = 0;
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (i < firstDigitIdx) {
      tokens.push({ key: `pre-${i}`, char: ch, isDigit: false });
    } else if (i > lastDigitIdx) {
      tokens.push({ key: `post-${i - lastDigitIdx}`, char: ch, isDigit: false });
    } else if (ch >= '0' && ch <= '9') {
      const rightPos = digitRightIndices.get(i) ?? 0;
      tokens.push({ key: `d-${rightPos}`, char: ch, isDigit: true });
    } else {
      sepIdx += 1;
      tokens.push({ key: `sep-${chars.length - i}-${sepIdx}`, char: ch, isDigit: false });
    }
  }

  return tokens;
}

/**
 * Returns +1 when increasing, -1 when decreasing, or 0 when unchanged.
 */
export function getNumericDirection(
  prevValue: number,
  nextValue: number
): 1 | -1 | 0 {
  if (!Number.isFinite(prevValue) || !Number.isFinite(nextValue)) return 0;
  if (Math.abs(nextValue - prevValue) < 1e-6) return 0;
  return nextValue > prevValue ? 1 : -1;
}

/**
 * Computes free-tier active slot fill ratio and visual tone without exceeding 1.
 */
export function formatSlotCapacity(
  activeCount: number,
  limit: number
): { ratio: number; tone: 'calm' | 'warn' | 'full' } {
  if (limit <= 0) return { ratio: 0, tone: 'calm' };
  const clamped = Math.max(0, activeCount);
  const ratio = Math.min(1, clamped / limit);
  if (clamped >= limit) {
    return { ratio, tone: 'full' };
  }
  if (ratio >= 0.8) {
    return { ratio, tone: 'warn' };
  }
  return { ratio, tone: 'calm' };
}
