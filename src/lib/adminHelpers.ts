import type { PaymentConfig } from '../config/payments';
import type {
  AdminAccountSummary,
  AdminOverviewSnapshot,
  AdminPaymentRecord,
  AdminPriceUpdate,
  AdminSettings,
} from './backend/types';
import { isValidDateString } from './money';

export const QUICK_REJECTION_REASONS: readonly string[] = [
  'We couldn’t find this payment in GCash.',
  'The amount received doesn’t match the plan price.',
  'The reference number looks incomplete or invalid.',
];

export interface AdminSummary {
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  paidBuyersCount: number;
  totalAccounts: number;
  approvedRevenuePhp: number;
}

export function summarizeAdminOverview(overview: AdminOverviewSnapshot): AdminSummary {
  let pendingCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  let approvedRevenuePhp = 0;

  for (const payment of overview.payments) {
    if (payment.status === 'pending') {
      pendingCount += 1;
    } else if (payment.status === 'approved') {
      approvedCount += 1;
      approvedRevenuePhp += payment.amount;
    } else {
      rejectedCount += 1;
    }
  }

  let paidBuyersCount = 0;
  for (const account of overview.accounts) {
    if (account.grant) paidBuyersCount += 1;
  }

  return {
    pendingCount,
    approvedCount,
    rejectedCount,
    paidBuyersCount,
    totalAccounts: overview.accounts.length,
    approvedRevenuePhp,
  };
}

/**
 * True when Supabase's live settings charge the same prices and active offer
 * window as `src/config/payments.ts`.
 */
export function adminPricesMatchConfig(
  settings: AdminSettings | null,
  config: PaymentConfig
): boolean {
  if (!settings) return false;
  if (settings.plus_monthly !== config.monthlyPrice.plus) return false;
  if (settings.pro_monthly !== config.monthlyPrice.pro) return false;

  const wantStarts = config.launchOffer.startsOn || null;
  const wantEnds = config.launchOffer.endsOn || null;
  const haveStarts = settings.offer_starts ?? null;
  const haveEnds = settings.offer_ends ?? null;

  if (haveStarts !== wantStarts || haveEnds !== wantEnds) return false;
  // When no offer dates are set on either side, no offer runs regardless of percent.
  if (!wantStarts && !wantEnds) return true;
  return settings.offer_percent === (config.launchOffer.percentOff || 0);
}

export function paymentConfigToAdminPrices(config: PaymentConfig): AdminPriceUpdate {
  return {
    plusMonthly: config.monthlyPrice.plus,
    proMonthly: config.monthlyPrice.pro,
    offerPercent: config.launchOffer.percentOff || 0,
    offerStarts: config.launchOffer.startsOn || null,
    offerEnds: config.launchOffer.endsOn || null,
  };
}

export type CheckedPaymentFilter = 'all' | 'approved' | 'rejected';

export function filterCheckedPayments(
  payments: readonly AdminPaymentRecord[],
  statusFilter: CheckedPaymentFilter,
  query: string
): AdminPaymentRecord[] {
  const q = query.trim().toLowerCase();
  return payments.filter((p) => {
    if (p.status === 'pending') return false;
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (!q) return true;
    const email = (p.email ?? '').toLowerCase();
    const ref = p.reference.toLowerCase();
    const plan = p.plan.toLowerCase();
    return email.includes(q) || ref.includes(q) || plan.includes(q);
  });
}

export type AccountPlanFilter = 'all' | 'paid' | 'free';

export function filterAdminAccounts(
  accounts: readonly AdminAccountSummary[],
  planFilter: AccountPlanFilter,
  query: string
): AdminAccountSummary[] {
  const q = query.trim().toLowerCase();
  return accounts.filter((a) => {
    if (planFilter === 'paid' && !a.grant) return false;
    if (planFilter === 'free' && a.grant) return false;
    if (!q) return true;
    return (a.email ?? '').toLowerCase().includes(q);
  });
}

export interface AdminPriceDraft {
  plus: string;
  pro: string;
  offerEnabled: boolean;
  offerPercent: string;
  offerStarts: string;
  offerEnds: string;
}

function parseWholePesos(raw: string): number | null {
  const clean = raw.trim();
  if (!/^\d+$/.test(clean)) return null;
  const value = Number(clean);
  if (!Number.isSafeInteger(value) || value < 0 || value > 100000) return null;
  return value;
}

export function validateAdminPriceDraft(
  draft: AdminPriceDraft
): { values?: AdminPriceUpdate; error?: string } {
  const plusMonthly = parseWholePesos(draft.plus);
  if (plusMonthly === null) {
    return { error: 'Plus price must be a whole peso amount from 0 to 100,000.' };
  }
  const proMonthly = parseWholePesos(draft.pro);
  if (proMonthly === null) {
    return { error: 'Pro price must be a whole peso amount from 0 to 100,000.' };
  }

  if (!draft.offerEnabled) {
    return {
      values: {
        plusMonthly,
        proMonthly,
        offerPercent: 0,
        offerStarts: null,
        offerEnds: null,
      },
    };
  }

  const percentClean = draft.offerPercent.trim();
  if (!/^\d+$/.test(percentClean)) {
    return { error: 'Offer discount must be a whole number from 1 to 90.' };
  }
  const offerPercent = Number(percentClean);
  if (!Number.isSafeInteger(offerPercent) || offerPercent < 1 || offerPercent > 90) {
    return { error: 'Offer discount must be between 1% and 90%.' };
  }

  const starts = draft.offerStarts.trim();
  const ends = draft.offerEnds.trim();
  if (!isValidDateString(starts) || !isValidDateString(ends)) {
    return { error: 'Choose valid start and end dates for the launch offer.' };
  }
  if (ends < starts) {
    return { error: 'The offer end date must be on or after the start date.' };
  }

  return {
    values: {
      plusMonthly,
      proMonthly,
      offerPercent,
      offerStarts: starts,
      offerEnds: ends,
    },
  };
}
