import type { PaidPlan } from '../types/subscription';

/**
 * Selling Subtrak Plus and Pro by GCash QR, with license keys the app checks itself.
 *
 * How a sale works: the buyer picks a plan, scans the QR and pays, sends the
 * receipt to `receiptUrl`, and the seller makes a key in the admin page
 * (`npm run admin`) or with `npm run license -- make plus "name, ref"` and
 * sends it back. The admin page edits the values below; it rewrites only
 * the PAYMENT_CONFIG block.
 * A key lasts one month; to renew, the buyer pays again and gets a new key
 * (`npm run license -- renew <old key> "name, ref"`).
 *
 * Everything here is public. The secret that signs keys never enters the
 * project (see scripts/license.mjs).
 *
 * A plan is on sale only when its price, receiptUrl and licensePublicKey are
 * all filled in; until then the app says Plus and Pro aren't available.
 */
export interface LaunchOffer {
  /** Percent off the first month, e.g. 40. */
  percentOff: number;
  /** First day of the offer, YYYY-MM-DD. Empty keeps the offer off. */
  startsOn: string;
  /** Last day of the offer, YYYY-MM-DD (inclusive). The same for everyone. */
  endsOn: string;
  /**
   * DTI Fair Trade permit number for the promo, shown with the offer as
   * "Per DTI Fair Trade Permit No. …". Get it before the offer starts.
   */
  permitNumber: string;
}

export interface PaymentConfig {
  /** The payee as GCash shows it after scanning, so buyers can check. */
  payeeName: string;
  /** Price of one month in pesos. 0 keeps that plan off sale. */
  monthlyPrice: Record<PaidPlan, number>;
  launchOffer: LaunchOffer;
  /** Where buyers send their receipt, e.g. a Messenger link "https://m.me/…". */
  receiptUrl: string;
  /** Names that place on the button, e.g. "Messenger". */
  receiptChannel: string;
  /** Public half of the signing key. Written by `npm run license -- init`. */
  licensePublicKey: string;
  /** Serials of keys that must stop working (refunded or leaked). */
  revokedSerials: string[];
}

export const PAYMENT_CONFIG: PaymentConfig = {
  payeeName: 'AR***E B.',
  monthlyPrice: { plus: 49, pro: 99 },
  launchOffer: {
    percentOff: 40,
    startsOn: '',
    endsOn: '',
    permitNumber: '',
  },
  receiptUrl: '',
  receiptChannel: '',
  licensePublicKey: '3U695YmewefVe+uYgJ2MFIwa3ECnxM7YEjR1krfkMuQ=',
  revokedSerials: ['822B47C9'],
};
