import type { PaymentConfig } from '../config/payments';

/** Pro can be bought once a price, a receipt channel and the public key are set. */
export function isProOnSale(config: PaymentConfig): boolean {
  return (
    config.priceLabel.trim().length > 0 &&
    config.receiptUrl.trim().length > 0 &&
    config.licensePublicKey.trim().length > 0
  );
}

/** Keys can be checked whenever the app ships a public key, on sale or not. */
export function canEnterLicenseKey(config: PaymentConfig): boolean {
  return config.licensePublicKey.trim().length > 0;
}

/** The price in words, e.g. "₱249, paid once". Null until Pro is on sale. */
export function getPriceInWords(config: PaymentConfig): string | null {
  return isProOnSale(config) ? `${config.priceLabel.trim()}, paid once` : null;
}
