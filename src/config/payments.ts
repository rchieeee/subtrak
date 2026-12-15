/**
 * Selling Subtrak Pro by GCash QR, with license keys the app checks itself.
 *
 * How a sale works: the buyer scans the QR in the Pro sheet and pays, sends
 * the receipt to `receiptUrl`, and the seller runs
 * `npm run license -- make pro "name, ref"` and sends back the key.
 *
 * Everything here is public. The secret that signs keys never enters the
 * project (see scripts/license.mjs).
 *
 * Pro is on sale only when priceLabel, receiptUrl and licensePublicKey are
 * all filled in; until then the app keeps saying Pro isn't available.
 */
export interface PaymentConfig {
  /** The payee as GCash shows it after scanning, so buyers can check. */
  payeeName: string;
  /** Shown before someone pays, e.g. "₱249". Must match what you accept. */
  priceLabel: string;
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
  priceLabel: '',
  receiptUrl: '',
  receiptChannel: '',
  licensePublicKey: '3U695YmewefVe+uYgJ2MFIwa3ECnxM7YEjR1krfkMuQ=',
  revokedSerials: [],
};
