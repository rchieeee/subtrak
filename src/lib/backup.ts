import { CATEGORIES } from '../data/categories';
import { CURRENCIES } from '../data/currencies';
import { getTodayLocalDateString, isValidDateString } from './money';
import type {
  BillingCycleUnit,
  CategoryId,
  CurrencyCode,
  PriceHistoryEntry,
  Subscription,
  SubscriptionStatus,
  UsageCheckin,
} from '../types/subscription';

export const BACKUP_FORMAT_VERSION = 1;
const MAX_BACKUP_BYTES = 2_000_000;
const VALID_CYCLE_UNITS = new Set<BillingCycleUnit>(['day', 'week', 'month', 'quarter', 'year']);
const VALID_STATUSES = new Set<SubscriptionStatus>(['active', 'cancelled']);

export interface BackupPayload {
  app: 'Subtrak';
  version: number;
  exportedAt: string;
  homeCurrency: CurrencyCode;
  paymentMethods: string[];
  subscriptions: Subscription[];
}

export interface ParsedBackup {
  subscriptions: Subscription[];
  homeCurrency: CurrencyCode;
  paymentMethods?: string[];
  exportedAt?: string;
  activeCount: number;
  cancelledCount: number;
  skippedCount: number;
}

export type BackupParseResult =
  | { ok: true; backup: ParsedBackup }
  | { ok: false; error: string };

function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CURRENCIES, value);
}

function isCategoryId(value: unknown): value is CategoryId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CATEGORIES, value);
}

function makeBackupId(prefix: string, idx: number): string {
  return `${prefix}_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

export function serializeBackup(input: {
  homeCurrency: CurrencyCode;
  paymentMethods: string[];
  subscriptions: Subscription[];
  exportedAt?: string;
}): string {
  const payload: BackupPayload = {
    app: 'Subtrak',
    version: BACKUP_FORMAT_VERSION,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    homeCurrency: input.homeCurrency,
    paymentMethods: input.paymentMethods,
    subscriptions: input.subscriptions,
  };
  return JSON.stringify(payload, null, 2);
}

function parseStrictNumber(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return Number.NaN;
    return Number(trimmed);
  }
  return Number.NaN;
}

function sanitizeSubscription(
  raw: unknown,
  idx: number,
  fallbackCurrency: CurrencyCode,
  today: string,
  nowIso: string,
  seenIds: Set<string>
): Subscription | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 120) : '';
  const amount = parseStrictNumber(obj.amount);
  if (!name || !Number.isFinite(amount) || amount < 0) return null;

  const currency: CurrencyCode = isCurrencyCode(obj.currency) ? obj.currency : fallbackCurrency;
  const cycleUnit: BillingCycleUnit =
    typeof obj.cycleUnit === 'string' && VALID_CYCLE_UNITS.has(obj.cycleUnit as BillingCycleUnit)
      ? (obj.cycleUnit as BillingCycleUnit)
      : 'month';
  const rawCycleCount = parseStrictNumber(obj.cycleCount);
  const cycleCount =
    Number.isFinite(rawCycleCount) && rawCycleCount >= 1 ? Math.min(365, Math.floor(rawCycleCount)) : 1;

  const nextBillingDate =
    typeof obj.nextBillingDate === 'string' && isValidDateString(obj.nextBillingDate)
      ? obj.nextBillingDate
      : today;

  const categoryId: CategoryId = isCategoryId(obj.categoryId) ? obj.categoryId : 'other';
  const status: SubscriptionStatus =
    typeof obj.status === 'string' && VALID_STATUSES.has(obj.status as SubscriptionStatus)
      ? (obj.status as SubscriptionStatus)
      : 'active';

  const isTrial = Boolean(obj.isTrial) && status === 'active';
  const trialEndsAt =
    isTrial && typeof obj.trialEndsAt === 'string' && isValidDateString(obj.trialEndsAt)
      ? obj.trialEndsAt
      : isTrial
      ? nextBillingDate
      : undefined;

  const cancelledAt =
    status === 'cancelled' && typeof obj.cancelledAt === 'string' && isValidDateString(obj.cancelledAt)
      ? obj.cancelledAt
      : status === 'cancelled'
      ? today
      : undefined;

  let id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : makeBackupId('sub', idx);
  if (seenIds.has(id)) id = makeBackupId('sub', idx);
  seenIds.add(id);

  const paymentMethod =
    typeof obj.paymentMethod === 'string' && obj.paymentMethod.trim()
      ? obj.paymentMethod.trim().slice(0, 60)
      : 'Visa';

  const rawReminder = parseStrictNumber(obj.reminderDaysBefore);
  const reminderDaysBefore =
    Number.isFinite(rawReminder) && rawReminder >= 0 ? Math.min(30, Math.round(rawReminder)) : 3;

  const color =
    typeof obj.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.color.trim())
      ? obj.color.trim()
      : '#248A3D';

  const iconText =
    typeof obj.iconText === 'string' && obj.iconText.trim()
      ? obj.iconText.trim().slice(0, 2).toUpperCase()
      : name.slice(0, 2).toUpperCase();

  const cancelUrl =
    typeof obj.cancelUrl === 'string' && /^https?:\/\//i.test(obj.cancelUrl.trim())
      ? obj.cancelUrl.trim().slice(0, 500)
      : undefined;

  const cancelSteps = Array.isArray(obj.cancelSteps)
    ? obj.cancelSteps
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 240))
        .slice(0, 20)
    : undefined;

  const notes =
    typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim().slice(0, 1000) : undefined;

  const priceHistory: PriceHistoryEntry[] = Array.isArray(obj.priceHistory)
    ? obj.priceHistory
        .map((entry, pIdx): PriceHistoryEntry | null => {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
          const e = entry as Record<string, unknown>;
          const eAmt = parseStrictNumber(e.amount);
          if (!Number.isFinite(eAmt) || eAmt < 0) return null;
          return {
            id: typeof e.id === 'string' && e.id.trim() ? e.id.trim().slice(0, 80) : makeBackupId('ph', pIdx),
            amount: eAmt,
            currency: isCurrencyCode(e.currency) ? e.currency : currency,
            changedAt:
              typeof e.changedAt === 'string' && isValidDateString(e.changedAt)
                ? e.changedAt
                : today,
          };
        })
        .filter((x): x is PriceHistoryEntry => x !== null)
        .slice(-50)
    : [];

  if (priceHistory.length === 0) {
    priceHistory.push({
      id: makeBackupId('ph', idx),
      amount,
      currency,
      changedAt: today,
    });
  }

  const usageCheckins: UsageCheckin[] = Array.isArray(obj.usageCheckins)
    ? obj.usageCheckins
        .map((entry, uIdx): UsageCheckin | null => {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
          const e = entry as Record<string, unknown>;
          if (typeof e.checkedInAt !== 'string' || !isValidDateString(e.checkedInAt)) return null;
          return {
            id: typeof e.id === 'string' && e.id.trim() ? e.id.trim().slice(0, 80) : makeBackupId('uc', uIdx),
            checkedInAt: e.checkedInAt,
          };
        })
        .filter((x): x is UsageCheckin => x !== null)
        .slice(-400)
    : [];

  return {
    id,
    templateId:
      typeof obj.templateId === 'string' && obj.templateId.trim()
        ? obj.templateId.trim().slice(0, 80)
        : undefined,
    name,
    amount,
    currency,
    cycleUnit,
    cycleCount,
    nextBillingDate,
    categoryId,
    paymentMethod,
    reminderDaysBefore,
    isTrial,
    trialEndsAt,
    status,
    cancelledAt,
    color,
    iconText,
    cancelUrl,
    cancelSteps: cancelSteps && cancelSteps.length > 0 ? cancelSteps : undefined,
    notes,
    priceHistory,
    usageCheckins,
    createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : nowIso,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : nowIso,
  };
}

/**
 * Validates and normalizes a Subtrak JSON backup file so corrupt, truncated,
 * or unrelated JSON files never damage the user's local list.
 */
export function parseBackupJson(
  rawText: string,
  fallbackCurrency: CurrencyCode = 'USD',
  today: string = getTodayLocalDateString()
): BackupParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: 'Choose a backup file or paste its contents first.' };
  }
  if (trimmed.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'That file is too large to be a Subtrak backup.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'That doesn’t look like a valid JSON backup file.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'That file isn’t a Subtrak backup.' };
  }

  const root = parsed as Record<string, unknown>;
  if (root.app !== undefined && root.app !== 'Subtrak') {
    return { ok: false, error: 'That file was made by another app, not Subtrak.' };
  }
  if (!Array.isArray(root.subscriptions)) {
    return { ok: false, error: 'That backup is missing its subscription list.' };
  }

  const homeCurrency: CurrencyCode = isCurrencyCode(root.homeCurrency)
    ? root.homeCurrency
    : fallbackCurrency;

  const nowIso = new Date().toISOString();
  const seenIds = new Set<string>();
  const subscriptions: Subscription[] = [];
  let skippedCount = 0;

  root.subscriptions.forEach((entry, idx) => {
    const clean = sanitizeSubscription(entry, idx, homeCurrency, today, nowIso, seenIds);
    if (clean) subscriptions.push(clean);
    else skippedCount += 1;
  });

  if (root.subscriptions.length > 0 && subscriptions.length === 0) {
    return {
      ok: false,
      error: 'None of the subscriptions in that file could be read.',
    };
  }

  const paymentMethods = Array.isArray(root.paymentMethods)
    ? Array.from(
        new Set(
          root.paymentMethods
            .filter((pm): pm is string => typeof pm === 'string' && pm.trim().length > 0)
            .map((pm) => pm.trim().slice(0, 60))
        )
      )
    : undefined;

  const exportedAt =
    typeof root.exportedAt === 'string' && !Number.isNaN(Date.parse(root.exportedAt))
      ? root.exportedAt
      : undefined;

  const activeCount = subscriptions.filter((s) => s.status === 'active').length;
  const cancelledCount = subscriptions.length - activeCount;

  return {
    ok: true,
    backup: {
      subscriptions,
      homeCurrency,
      paymentMethods: paymentMethods && paymentMethods.length > 0 ? paymentMethods : undefined,
      exportedAt,
      activeCount,
      cancelledCount,
      skippedCount,
    },
  };
}
