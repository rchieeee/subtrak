import type { CurrencyCode, PaidPlan, Subscription } from '../../types/subscription';

/** What an account keeps in sync across devices. Theme and install hints stay per device. */
export interface SyncedData {
  subscriptions: Subscription[];
  homeCurrency: CurrencyCode;
  paymentMethods: string[];
}

export interface ListMeta {
  /** Goes up by one on every save, so two devices can't overwrite each other unseen. */
  version: number;
  hash: string;
  updatedAt: string;
}

export interface SavedList extends ListMeta {
  data: SyncedData;
}

export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRecord {
  id: string;
  plan: PaidPlan;
  /** Pesos, set by the server from the price that day. */
  amount: number;
  reference: string;
  status: PaymentStatus;
  createdAt: string;
  decidedAt: string | null;
  /** Why a payment wasn't approved. */
  reason: string | null;
  /** Last day of the month an approved payment bought. */
  validUntil: string | null;
}

/** What one month of a plan costs this account today, as the server will check the payment. */
export interface PriceQuote {
  monthly: number;
  /** What to pay now: the launch offer's first-month price, or the monthly price. */
  amount: number;
  /** True when `amount` is the launch offer's first-month price. */
  firstMonth: boolean;
}

export interface AccountGrant {
  plan: PaidPlan;
  /** Last day the plan works, YYYY-MM-DD (inclusive). */
  validUntil: string;
}

export interface AccountSnapshot {
  account: { id: string; email: string; createdAt: string };
  /** The plan approved payments give today, if any. */
  grant: AccountGrant | null;
  ended: { plan: PaidPlan; on: string } | null;
  /** True once any payment was sent, so the launch offer doesn't apply again. */
  paidBefore: boolean;
  /** Each plan's price for this account today; null while a plan isn't on sale. Missing from older servers. */
  prices?: Record<PaidPlan, PriceQuote | null>;
  /** Newest first. */
  payments: PaymentRecord[];
  list: ListMeta | null;
}

export interface SignInResult {
  token: string;
  accountId: string;
  email: string;
}

export interface AdminPaymentRecord extends PaymentRecord {
  email: string | null;
  firstMonth: boolean;
}

export interface AdminAccountSummary {
  email: string | null;
  createdAt: string;
  grant: AccountGrant | null;
  listSavedAt: string | null;
}

export interface AdminSettings {
  plus_monthly: number;
  pro_monthly: number;
  offer_percent: number;
  offer_starts: string | null;
  offer_ends: string | null;
  time_zone: string;
  updated_at: string;
}

export interface AdminOverviewSnapshot {
  payments: AdminPaymentRecord[];
  accounts: AdminAccountSummary[];
  settings: AdminSettings | null;
}

export interface AdminPriceUpdate {
  plusMonthly: number;
  proMonthly: number;
  offerPercent: number;
  offerStarts: string | null;
  offerEnds: string | null;
}

export interface Backend {
  kind: 'practice' | 'supabase';
  requestCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<SignInResult>;
  signOut(token: string): Promise<void>;
  getAccount(token: string): Promise<AccountSnapshot>;
  deleteAccount(token: string): Promise<void>;
  submitPayment(token: string, payment: { plan: PaidPlan; reference: string }): Promise<PaymentRecord>;
  getList(token: string): Promise<SavedList | null>;
  putList(
    token: string,
    list: { data: SyncedData; hash: string; baseVersion: number | null }
  ): Promise<ListMeta>;
  getAdminOverview(token: string): Promise<AdminOverviewSnapshot>;
  decidePayment(
    token: string,
    paymentId: string,
    decision: 'approve' | 'reject',
    reason?: string | null
  ): Promise<PaymentRecord>;
  setAdminPrices(token: string, prices: AdminPriceUpdate): Promise<AdminSettings>;
}

/** A failed request. status 0 means the server couldn't be reached at all. */
export class BackendError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
