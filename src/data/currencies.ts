import type { CurrencyCode } from '../types/subscription';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  decimals: number;
  /** Value of 1 USD in this currency (offline fallback rates; Phase 3 syncs live FX). */
  rateFromUsd: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2, rateFromUsd: 1 },
  PHP: { code: 'PHP', symbol: '₱', name: 'Philippine Peso', decimals: 2, rateFromUsd: 58.2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2, rateFromUsd: 0.94 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2, rateFromUsd: 0.79 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', decimals: 2, rateFromUsd: 1.41 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2, rateFromUsd: 1.56 },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2, rateFromUsd: 1.35 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0, rateFromUsd: 153 },
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2, rateFromUsd: 84.8 },
  KRW: { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimals: 0, rateFromUsd: 1430 },
  MYR: { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', decimals: 2, rateFromUsd: 4.46 },
  IDR: { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', decimals: 0, rateFromUsd: 16000 },
};

export const CURRENCY_LIST: CurrencyMeta[] = Object.values(CURRENCIES);

export const QUICK_CURRENCIES: CurrencyCode[] = ['USD', 'PHP', 'EUR', 'GBP', 'SGD', 'CAD', 'AUD'];
