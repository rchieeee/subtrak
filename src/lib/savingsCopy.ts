import { convertCurrency } from './money';
import type { CurrencyCode } from '../types/subscription';

/**
 * Formats an annual savings figure into a tangible everyday equivalence
 * using USD-normalized milestones, keeping singular/plural forms clean.
 */
export function formatSavingsEquivalent(
  yearlyAmount: number,
  currency: CurrencyCode
): string | null {
  if (!Number.isFinite(yearlyAmount) || yearlyAmount <= 0) return null;
  const usd = convertCurrency(yearlyAmount, currency, 'USD');
  if (usd < 15) return null;

  if (usd < 60) {
    const count = Math.max(1, Math.round(usd / 5));
    return count === 1 ? '≈ 1 iced coffee kept' : `≈ ${count} iced coffees kept`;
  }

  if (usd < 200) {
    const count = Math.max(1, Math.round(usd / 15));
    return count === 1 ? '≈ 1 movie night kept' : `≈ ${count} movie nights kept`;
  }

  if (usd < 500) {
    const count = Math.max(1, Math.round(usd / 45));
    return count === 1 ? '≈ 1 nice dinner kept' : `≈ ${count} nice dinners kept`;
  }

  const count = Math.max(1, Math.round(usd / 350));
  return count === 1
    ? '≈ 1 weekend getaway funded'
    : `≈ ${count} weekend getaways funded`;
}
