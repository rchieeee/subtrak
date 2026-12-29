import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { SERVICE_TEMPLATES } from '../data/templates';
import type { SyncedData } from '../lib/backend/types';
import {
  addDaysToDateString,
  convertCurrency,
  getTodayLocalDateString,
  roundCurrencyAmount,
} from '../lib/money';
import type {
  AccountPlan,
  BillingCycleUnit,
  CategoryId,
  CurrencyCode,
  Entitlement,
  PlanLicense,
  ServiceTemplate,
  Subscription,
  ThemePreference,
} from '../types/subscription';

const memoryStorage = new Map<string, string>();

/**
 * SSR-safe storage adapter:
 * - On native (iOS/Android), uses AsyncStorage
 * - On browser web, uses window.localStorage
 * - During Node static prerender (`expo export`), falls back to in-memory Map
 */
export const safeStateStorage: StateStorage = {
  getItem: async (name: string) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          return window.localStorage.getItem(name);
        } catch {
          return memoryStorage.get(name) ?? null;
        }
      }
      return memoryStorage.get(name) ?? null;
    }
    return AsyncStorage.getItem(name);
  },
  setItem: async (name: string, value: string) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(name, value);
          return;
        } catch {
          memoryStorage.set(name, value);
          return;
        }
      }
      memoryStorage.set(name, value);
      return;
    }
    await AsyncStorage.setItem(name, value);
  },
  removeItem: async (name: string) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.removeItem(name);
          return;
        } catch {
          memoryStorage.delete(name);
          return;
        }
      }
      memoryStorage.delete(name);
      return;
    }
    await AsyncStorage.removeItem(name);
  },
};

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface NewSubscriptionInput {
  templateId?: string;
  name: string;
  amount: number;
  currency: CurrencyCode;
  cycleUnit: BillingCycleUnit;
  cycleCount: number;
  nextBillingDate: string;
  categoryId: CategoryId;
  paymentMethod: string;
  reminderDaysBefore: number;
  isTrial: boolean;
  trialEndsAt?: string;
  color: string;
  iconText: string;
  cancelUrl?: string;
  cancelSteps?: string[];
  notes?: string;
}

export type UpdateSubscriptionInput = Partial<NewSubscriptionInput>;

interface SubscriptionState {
  hasHydrated: boolean;
  subscriptions: Subscription[];
  homeCurrency: CurrencyCode;
  themePreference: ThemePreference;
  paymentMethods: string[];
  entitlement: Entitlement;
  notificationsEnabled: boolean;
  installNudgeDismissed: boolean;
  hasCompletedOnboarding: boolean;

  setHasHydrated: (hydrated: boolean) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  addSubscription: (input: NewSubscriptionInput) => Subscription;
  addBulkFromTemplates: (templates: ServiceTemplate[], overrideCurrency?: CurrencyCode) => number;
  updateSubscription: (id: string, patch: UpdateSubscriptionInput) => void;
  cancelSubscription: (id: string) => void;
  reactivateSubscription: (id: string) => void;
  deleteSubscription: (id: string) => void;
  restoreSubscription: (sub: Subscription) => void;
  logUsageCheckin: (id: string) => void;
  undoLastUsageCheckin: (id: string) => void;
  setHomeCurrency: (currency: CurrencyCode) => void;
  setThemePreference: (theme: ThemePreference) => void;
  addPaymentMethod: (label: string) => void;
  removePaymentMethod: (label: string) => void;
  dismissInstallNudge: () => void;
  completeOnboarding: () => void;
  /** Plus or Pro from a license key on this device (re-checked in lib/entitlements). */
  activateLicense: (license: PlanLicense) => void;
  /** The signed-in account's plan, or undefined after signing out. */
  setAccountPlan: (plan: AccountPlan | undefined) => void;
  /** Replaces the synced part of the data with the account's saved list. */
  replaceSyncedData: (data: SyncedData) => void;
  loadDemoData: () => void;
  resetAllData: () => void;
  restoreSnapshot: (snapshot: {
    subscriptions: Subscription[];
    hasCompletedOnboarding: boolean;
    installNudgeDismissed: boolean;
    homeCurrency?: CurrencyCode;
    paymentMethods?: string[];
  }) => void;
}

const DEFAULT_PAYMENT_METHODS = [
  'Visa',
  'Mastercard',
  'PayPal',
  'Apple Pay',
  'GCash',
  'Bank Card',
];

function createSubscriptionFromInput(input: NewSubscriptionInput): Subscription {
  const today = getTodayLocalDateString();
  const nowIso = new Date().toISOString();
  const cleanName = input.name.trim() || 'Subscription';
  const cleanIcon =
    input.iconText.trim().slice(0, 2).toUpperCase() ||
    cleanName.slice(0, 2).toUpperCase();

  return {
    id: makeId('sub'),
    templateId: input.templateId,
    name: cleanName,
    amount: Math.max(0, Number(input.amount) || 0),
    currency: input.currency,
    cycleUnit: input.cycleUnit,
    cycleCount: Math.max(1, Math.floor(input.cycleCount) || 1),
    nextBillingDate: input.nextBillingDate || addDaysToDateString(today, 30),
    categoryId: input.categoryId,
    paymentMethod: input.paymentMethod || 'Visa',
    reminderDaysBefore: Math.max(0, input.reminderDaysBefore ?? 3),
    isTrial: Boolean(input.isTrial),
    trialEndsAt: input.isTrial ? input.trialEndsAt || input.nextBillingDate : undefined,
    status: 'active',
    color: input.color || '#10B981',
    iconText: cleanIcon,
    cancelUrl: input.cancelUrl,
    cancelSteps: input.cancelSteps,
    notes: input.notes?.trim() || undefined,
    priceHistory: [
      {
        id: makeId('ph'),
        amount: Math.max(0, Number(input.amount) || 0),
        currency: input.currency,
        changedAt: today,
      },
    ],
    usageCheckins: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function buildDemoSubscriptions(): Subscription[] {
  const today = getTodayLocalDateString();
  const byId = (id: string) => SERVICE_TEMPLATES.find((t) => t.id === id);

  const netflix = byId('netflix')!;
  const spotify = byId('spotify')!;
  const chatgpt = byId('chatgpt-plus')!;
  const icloud = byId('icloud-plus')!;
  const canva = byId('canva-pro')!;
  const gym = byId('gym-membership')!;

  const nowIso = new Date().toISOString();

  return [
    {
      ...createSubscriptionFromInput({
        templateId: chatgpt.id,
        name: chatgpt.name,
        amount: 20,
        currency: 'USD',
        cycleUnit: 'month',
        cycleCount: 1,
        nextBillingDate: addDaysToDateString(today, 2),
        categoryId: chatgpt.categoryId,
        paymentMethod: 'Visa',
        reminderDaysBefore: 3,
        isTrial: true,
        trialEndsAt: addDaysToDateString(today, 2),
        color: chatgpt.color,
        iconText: chatgpt.monogram,
        cancelUrl: chatgpt.cancelUrl,
        cancelSteps: chatgpt.cancelSteps,
        notes: 'Testing Pro workflow before trial ends',
      }),
      usageCheckins: [
        { id: makeId('uc'), checkedInAt: addDaysToDateString(today, -1) },
        { id: makeId('uc'), checkedInAt: addDaysToDateString(today, -3) },
        { id: makeId('uc'), checkedInAt: addDaysToDateString(today, -5) },
      ],
    },
    {
      ...createSubscriptionFromInput({
        templateId: netflix.id,
        name: netflix.name,
        amount: 15.49,
        currency: 'USD',
        cycleUnit: 'month',
        cycleCount: 1,
        nextBillingDate: addDaysToDateString(today, 6),
        categoryId: netflix.categoryId,
        paymentMethod: 'Mastercard',
        reminderDaysBefore: 3,
        isTrial: false,
        color: netflix.color,
        iconText: netflix.monogram,
        cancelUrl: netflix.cancelUrl,
        cancelSteps: netflix.cancelSteps,
      }),
      priceHistory: [
        { id: makeId('ph'), amount: 13.99, currency: 'USD', changedAt: addDaysToDateString(today, -180) },
        { id: makeId('ph'), amount: 15.49, currency: 'USD', changedAt: addDaysToDateString(today, -15) },
      ],
      usageCheckins: [
        { id: makeId('uc'), checkedInAt: addDaysToDateString(today, -2) },
        { id: makeId('uc'), checkedInAt: addDaysToDateString(today, -9) },
      ],
    },
    {
      ...createSubscriptionFromInput({
        templateId: spotify.id,
        name: spotify.name,
        amount: 11.99,
        currency: 'USD',
        cycleUnit: 'month',
        cycleCount: 1,
        nextBillingDate: addDaysToDateString(today, 11),
        categoryId: spotify.categoryId,
        paymentMethod: 'Apple Pay',
        reminderDaysBefore: 3,
        isTrial: false,
        color: spotify.color,
        iconText: spotify.monogram,
        cancelUrl: spotify.cancelUrl,
        cancelSteps: spotify.cancelSteps,
      }),
      usageCheckins: Array.from({ length: 10 }, (_, idx) => ({
        id: makeId('uc'),
        checkedInAt: addDaysToDateString(today, -(idx * 2)),
      })),
    },
    createSubscriptionFromInput({
      templateId: icloud.id,
      name: icloud.name,
      amount: 2.99,
      currency: 'USD',
      cycleUnit: 'month',
      cycleCount: 1,
      nextBillingDate: addDaysToDateString(today, 18),
      categoryId: icloud.categoryId,
      paymentMethod: 'Apple Pay',
      reminderDaysBefore: 3,
      isTrial: false,
      color: icloud.color,
      iconText: icloud.monogram,
      cancelUrl: icloud.cancelUrl,
      cancelSteps: icloud.cancelSteps,
    }),
    createSubscriptionFromInput({
      templateId: canva.id,
      name: canva.name,
      amount: 119.99,
      currency: 'USD',
      cycleUnit: 'year',
      cycleCount: 1,
      nextBillingDate: addDaysToDateString(today, 25),
      categoryId: canva.categoryId,
      paymentMethod: 'PayPal',
      reminderDaysBefore: 7,
      isTrial: false,
      color: canva.color,
      iconText: canva.monogram,
      cancelUrl: canva.cancelUrl,
      cancelSteps: canva.cancelSteps,
    }),
    {
      ...createSubscriptionFromInput({
        templateId: gym.id,
        name: gym.name,
        amount: 35,
        currency: 'USD',
        cycleUnit: 'month',
        cycleCount: 1,
        nextBillingDate: addDaysToDateString(today, 12),
        categoryId: gym.categoryId,
        paymentMethod: 'Bank Card',
        reminderDaysBefore: 3,
        isTrial: false,
        color: gym.color,
        iconText: gym.monogram,
        cancelUrl: gym.cancelUrl,
        cancelSteps: gym.cancelSteps,
      }),
      status: 'cancelled',
      cancelledAt: addDaysToDateString(today, -4),
      updatedAt: nowIso,
    },
  ];
}

export const useSubscriptionStore = create<SubscriptionState>()(
  persist(
    (set, get) => ({
      hasHydrated: false,
      subscriptions: [],
      homeCurrency: 'USD',
      themePreference: 'system',
      paymentMethods: DEFAULT_PAYMENT_METHODS,
      entitlement: { plan: 'free', expiresAt: null },
      notificationsEnabled: Platform.OS !== 'web',
      installNudgeDismissed: false,
      hasCompletedOnboarding: false,

      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
      setNotificationsEnabled: (enabled) => set({ notificationsEnabled: enabled }),

      addSubscription: (input) => {
        const created = createSubscriptionFromInput(input);
        set((state) => ({
          subscriptions: [created, ...state.subscriptions],
          hasCompletedOnboarding: true,
        }));
        return created;
      },

      addBulkFromTemplates: (templates, overrideCurrency) => {
        if (templates.length === 0) return 0;
        const today = getTodayLocalDateString();
        const existingTemplateIds = new Set(
          get().subscriptions.map((s) => s.templateId).filter(Boolean)
        );
        const created: Subscription[] = [];

        templates.forEach((tpl, idx) => {
          if (existingTemplateIds.has(tpl.id)) return;
          const targetCurrency = overrideCurrency ?? tpl.defaultCurrency;
          const targetAmount =
            targetCurrency === tpl.defaultCurrency
              ? tpl.defaultAmount
              : roundCurrencyAmount(
                  convertCurrency(tpl.defaultAmount, tpl.defaultCurrency, targetCurrency),
                  targetCurrency
                );
          // Stagger renewal dates naturally over the next month for cleaner demo calendar
          const offsetDays = ((idx * 4 + 5) % 28) + 1;
          created.push(
            createSubscriptionFromInput({
              templateId: tpl.id,
              name: tpl.name,
              amount: targetAmount,
              currency: targetCurrency,
              cycleUnit: tpl.defaultCycleUnit,
              cycleCount: tpl.defaultCycleCount,
              nextBillingDate: addDaysToDateString(today, offsetDays),
              categoryId: tpl.categoryId,
              paymentMethod: get().paymentMethods[0] || 'Visa',
              reminderDaysBefore: 3,
              isTrial: false,
              color: tpl.color,
              iconText: tpl.monogram,
              cancelUrl: tpl.cancelUrl,
              cancelSteps: tpl.cancelSteps,
            })
          );
        });

        set((state) => ({
          subscriptions: [...created, ...state.subscriptions],
          hasCompletedOnboarding: true,
        }));
        return created.length;
      },

      updateSubscription: (id, patch) => {
        const today = getTodayLocalDateString();
        set((state) => ({
          subscriptions: state.subscriptions.map((sub) => {
            if (sub.id !== id) return sub;
            const nextAmount =
              patch.amount !== undefined ? Math.max(0, Number(patch.amount) || 0) : sub.amount;
            const nextCurrency = patch.currency ?? sub.currency;
            const priceChanged =
              nextAmount !== sub.amount || nextCurrency !== sub.currency;

            const updatedPriceHistory = priceChanged
              ? [
                  ...sub.priceHistory,
                  {
                    id: makeId('ph'),
                    amount: nextAmount,
                    currency: nextCurrency,
                    changedAt: today,
                  },
                ]
              : sub.priceHistory;

            return {
              ...sub,
              ...patch,
              amount: nextAmount,
              currency: nextCurrency,
              cycleCount:
                patch.cycleCount !== undefined
                  ? Math.max(1, Math.floor(patch.cycleCount) || 1)
                  : sub.cycleCount,
              trialEndsAt:
                patch.isTrial === false
                  ? undefined
                  : patch.trialEndsAt ?? sub.trialEndsAt,
              priceHistory: updatedPriceHistory,
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
      },

      cancelSubscription: (id) => {
        const today = getTodayLocalDateString();
        set((state) => ({
          subscriptions: state.subscriptions.map((sub) =>
            sub.id === id
              ? {
                  ...sub,
                  status: 'cancelled',
                  isTrial: false,
                  cancelledAt: today,
                  updatedAt: new Date().toISOString(),
                }
              : sub
          ),
        }));
      },

      reactivateSubscription: (id) => {
        set((state) => ({
          subscriptions: state.subscriptions.map((sub) =>
            sub.id === id
              ? {
                  ...sub,
                  status: 'active',
                  cancelledAt: undefined,
                  updatedAt: new Date().toISOString(),
                }
              : sub
          ),
        }));
      },

      deleteSubscription: (id) => {
        set((state) => ({
          subscriptions: state.subscriptions.filter((sub) => sub.id !== id),
        }));
      },

      restoreSubscription: (sub) => {
        set((state) => {
          if (state.subscriptions.some((existing) => existing.id === sub.id)) {
            return state;
          }
          return {
            subscriptions: [sub, ...state.subscriptions],
            hasCompletedOnboarding: true,
          };
        });
      },

      logUsageCheckin: (id) => {
        const today = getTodayLocalDateString();
        set((state) => ({
          subscriptions: state.subscriptions.map((sub) => {
            if (sub.id !== id) return sub;
            return {
              ...sub,
              usageCheckins: [
                ...sub.usageCheckins,
                { id: makeId('uc'), checkedInAt: today },
              ],
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
      },

      undoLastUsageCheckin: (id) => {
        set((state) => ({
          subscriptions: state.subscriptions.map((sub) => {
            if (sub.id !== id || sub.usageCheckins.length === 0) return sub;
            return {
              ...sub,
              usageCheckins: sub.usageCheckins.slice(0, -1),
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
      },

      setHomeCurrency: (currency) => set({ homeCurrency: currency }),

      setThemePreference: (themePreference) => set({ themePreference }),

      addPaymentMethod: (label) => {
        const trimmed = label.trim();
        if (!trimmed) return;
        set((state) => {
          if (state.paymentMethods.some((pm) => pm.toLowerCase() === trimmed.toLowerCase())) {
            return state;
          }
          return { paymentMethods: [...state.paymentMethods, trimmed] };
        });
      },

      removePaymentMethod: (label) => {
        set((state) => ({
          paymentMethods: state.paymentMethods.filter((pm) => pm !== label),
        }));
      },

      dismissInstallNudge: () => set({ installNudgeDismissed: true }),

      completeOnboarding: () => set({ hasCompletedOnboarding: true }),

      activateLicense: (license) =>
        set((state) => ({
          entitlement: {
            ...state.entitlement,
            plan: license.tier,
            expiresAt: license.validUntil,
            license,
          },
        })),

      setAccountPlan: (plan) =>
        set((state) => {
          const { server: _previous, ...rest } = state.entitlement;
          return { entitlement: plan ? { ...rest, server: plan } : rest };
        }),

      replaceSyncedData: (data) =>
        set((state) => ({
          subscriptions: data.subscriptions,
          homeCurrency: data.homeCurrency,
          paymentMethods: data.paymentMethods,
          hasCompletedOnboarding: state.hasCompletedOnboarding || data.subscriptions.length > 0,
        })),


      loadDemoData: () => {
        set({
          subscriptions: buildDemoSubscriptions(),
          hasCompletedOnboarding: true,
        });
      },

      resetAllData: () => {
        set({
          subscriptions: [],
          hasCompletedOnboarding: false,
          installNudgeDismissed: false,
        });
      },

      restoreSnapshot: (snapshot) => {
        set((state) => ({
          subscriptions: snapshot.subscriptions,
          hasCompletedOnboarding: snapshot.hasCompletedOnboarding,
          installNudgeDismissed: snapshot.installNudgeDismissed,
          homeCurrency: snapshot.homeCurrency ?? state.homeCurrency,
          paymentMethods: snapshot.paymentMethods ?? state.paymentMethods,
        }));
      },
    }),
    {
      name: 'subtrak-storage-v1',
      storage: createJSONStorage(() => safeStateStorage),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      partialize: (state) => ({
        subscriptions: state.subscriptions,
        homeCurrency: state.homeCurrency,
        themePreference: state.themePreference,
        paymentMethods: state.paymentMethods,
        entitlement: state.entitlement,
        notificationsEnabled: state.notificationsEnabled,
        installNudgeDismissed: state.installNudgeDismissed,
        hasCompletedOnboarding: state.hasCompletedOnboarding,
      }),
    }
  )
);
