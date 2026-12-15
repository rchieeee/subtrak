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

export type EntitlementPlan = 'free' | 'pro';

export interface ProLicense {
  /** The Polar license key as the buyer pasted it (whitespace removed). */
  key: string;
  /** This device's activation, or null when the key has no device limit. */
  activationId: string | null;
  /** Which Polar account issued it; sandbox keys never unlock a live build. */
  environment: 'sandbox' | 'production';
  activatedAt: string;
  lastCheckedAt: string;
}

export interface Entitlement {
  plan: EntitlementPlan;
  expiresAt: string | null;
  /** Present when Pro came from a Polar license key. */
  license?: ProLicense;
}

export interface WaitlistEntry {
  email: string;
  joinedAt: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';
