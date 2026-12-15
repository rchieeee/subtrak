/**
 * Order codes, e.g. "PLUS-29-K7Q2": the plan, the amount paid in pesos and
 * four random characters. The buyer's receipt message carries one, so the
 * owner can match a GCash receipt to what was bought without asking.
 *
 * Keep this file free of imports: the admin page loads it straight from Node.
 */

export type OrderPlan = 'plus' | 'pro';

export interface OrderCode {
  plan: OrderPlan;
  amount: number;
  code: string;
}

// No 0/O or 1/I, so a code read off a screenshot can't be mistyped.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Four random characters that tell one order from another. */
export function makeOrderTail(random: () => number = Math.random): string {
  let tail = '';
  for (let i = 0; i < 4; i += 1) tail += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return tail;
}

export function formatOrderCode(plan: OrderPlan, amount: number, tail: string): string {
  return `${plan.toUpperCase()}-${Math.round(amount)}-${tail}`;
}

export function makeOrderCode(
  plan: OrderPlan,
  amount: number,
  random: () => number = Math.random
): string {
  return formatOrderCode(plan, amount, makeOrderTail(random));
}

/** Finds an order code anywhere in pasted text, in any case. Null when there is none. */
export function parseOrderCode(text: string): OrderCode | null {
  const match = /\b(PLUS|PRO)-(\d{1,6})-([A-HJ-NP-Z2-9]{4})\b/i.exec(text);
  if (!match) return null;
  const plan = match[1].toLowerCase() as OrderPlan;
  return { plan, amount: Number(match[2]), code: match[0].toUpperCase() };
}
