import type { AppIconName } from '../components/ui/AppIcon';

export type BillingCycleUnit = 'day' | 'week' | 'month' | 'quarter' | 'year';

export type SubscriptionStatus = 'active' | 'cancelled';

export type CategoryId =
  | 'entertainment'
  | 'music'
  | 'ai_productivity'
  | 'cloud_tech'
  | 'gaming'
  | 'fitness_health'
  | 'news_learning'
  | 'utilities'
  | 'other';

export type CurrencyCode =
  | 'USD'
  | 'PHP'
  | 'EUR'
  | 'GBP'
  | 'CAD'
  | 'AUD'
  | 'SGD'
  | 'JPY'
  | 'INR'
  | 'KRW'
  | 'MYR'
  | 'IDR';

export interface PriceHistoryEntry {
  id: string;
  amount: number;
  currency: CurrencyCode;
  changedAt: string; // YYYY-MM-DD
}

export interface UsageCheckin {
  id: string;
  checkedInAt: string; // YYYY-MM-DD
}

export interface Subscription {
  id: string;
  templateId?: string;
  name: string;
  amount: number;
  currency: CurrencyCode;
  cycleUnit: BillingCycleUnit;
  cycleCount: number;
  nextBillingDate: string; // YYYY-MM-DD
  categoryId: CategoryId;
  paymentMethod: string;
  reminderDaysBefore: number;
  isTrial: boolean;
  trialEndsAt?: string; // YYYY-MM-DD
  status: SubscriptionStatus;
  cancelledAt?: string; // YYYY-MM-DD
  color: string;
  iconText: string;
  cancelUrl?: string;
  cancelSteps?: string[];
  notes?: string;
  priceHistory: PriceHistoryEntry[];
  usageCheckins: UsageCheckin[];
  createdAt: string;
  updatedAt: string;
}

export interface ServiceTemplate {
  id: string;
  name: string;
  categoryId: CategoryId;
  defaultAmount: number;
  defaultCurrency: CurrencyCode;
  defaultCycleUnit: BillingCycleUnit;
  defaultCycleCount: number;
  color: string;
  monogram: string;
  cancelUrl: string;
  cancelSteps: string[];
  popular?: boolean;
}

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  icon: AppIconName;
  color: string;
}

export type EntitlementPlan = 'free' | 'plus' | 'pro';

/** The plans people pay for, a month at a time. */
export type PaidPlan = Exclude<EntitlementPlan, 'free'>;

export interface PlanLicense {
  /** The license key, normalized (see lib/license.ts). Re-checked on every read. */
  key: string;
  /** The key's serial, e.g. "1A2B3C4D". */
  serial: string;
  tier: PaidPlan;
  /** Last day the key works, YYYY-MM-DD (inclusive). */
  validUntil: string;
  activatedAt: string;
}

export interface Entitlement {
  /** What the last key granted. The key itself is the truth: see getPlanStatus. */
  plan: EntitlementPlan;
  /** Mirrors license.validUntil; null on the free plan. */
  expiresAt: string | null;
  /** The most recent key pasted on this device, kept after it ends. */
  license?: PlanLicense;
  /** The plan from the signed-in account's approved payments (see lib/backend). */
  server?: AccountPlan;
}

export interface AccountPlan {
  /** The plan the account has today, as the server last said. */
  grant: { plan: PaidPlan; validUntil: string } | null;
  ended: { plan: PaidPlan; on: string } | null;
  /** A payment was sent before, so the launch offer no longer applies. */
  paidBefore: boolean;
}

export interface WaitlistEntry {
  email: string;
  joinedAt: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';
