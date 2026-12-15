/**
 * Price maths shared by the app and the admin page (scripts/admin), so a
 * price the owner previews is the price buyers see.
 *
 * Keep this file free of imports: the admin page loads it straight from Node.
 */

/** 40% off ₱49 is ₱29.40; buyers see and pay ₱29. */
export function getOfferPrice(monthly: number, percentOff: number): number {
  return Math.round((monthly * (100 - percentOff)) / 100);
}

/** "₱49". Prices are whole pesos. */
export function formatPeso(amount: number): string {
  return `₱${Math.round(amount).toLocaleString('en-US')}`;
}
