/**
 * Selling Subtrak Pro through Polar (polar.sh), the merchant of record.
 *
 * Everything here is public and safe to ship: an Organization ID, a checkout
 * link and the customer portal address. NEVER put a Polar access token in
 * this file or anywhere in the app; license keys are checked through Polar's
 * customer-portal endpoints, which need no token.
 *
 * While organizationId or checkoutUrl is empty, Pro is not on sale and the
 * app keeps saying so. Sandbox and production are separate Polar accounts:
 * switch every value together when going live.
 */
export type PolarEnvironment = 'sandbox' | 'production';
export type PolarBilling = 'once' | 'monthly' | 'yearly';

export interface PolarConfig {
  environment: PolarEnvironment;
  /** Polar → Settings → "Organization ID". */
  organizationId: string;
  /** Polar → Catalog → Checkout Links → the link for "Subtrak Pro". */
  checkoutUrl: string;
  /** The part after /dashboard/ in the Polar address bar, e.g. "subtrak". */
  organizationSlug: string;
  /** Shown before someone pays, e.g. "$4.99". Must match the price in Polar. */
  priceLabel: string;
  /** How the Polar product is priced. Must match Polar. */
  billing: PolarBilling;
  /** Devices one key unlocks. Must match "Limit activations" on the benefit. */
  activationLimit: number;
}

export const POLAR_CONFIG: PolarConfig = {
  environment: 'sandbox',
  organizationId: '',
  checkoutUrl: '',
  organizationSlug: '',
  priceLabel: '',
  billing: 'once',
  activationLimit: 3,
};
