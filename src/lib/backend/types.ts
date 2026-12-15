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
  /** Newest first. */
  payments: PaymentRecord[];
  list: ListMeta | null;
}

export interface SignInResult {
  token: string;
  accountId: string;
  email: string;
}

export interface Backend {
  kind: 'practice';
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
}

/** A failed request. status 0 means the server couldn't be reached at all. */
export class BackendError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
