import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { PaymentRecord, PriceQuote } from '../lib/backend/types';
import type { PaidPlan } from '../types/subscription';
import { safeStateStorage } from './useSubscriptionStore';

export interface AccountSession {
  email: string;
  accountId: string;
  /** Sent with each request. Stored on this device only, like any app's sign-in. */
  token: string;
  /** Which server signed in, so a practice sign-in never meets a real server. */
  backend: 'practice' | 'supabase';
}

export type SyncStatus = 'idle' | 'syncing' | 'saved' | 'conflict' | 'offline' | 'error';

interface AccountState {
  session: AccountSession | null;
  /** The account version this device last matched, and its data's fingerprint then. */
  syncedVersion: number | null;
  syncedHash: string | null;
  syncedAt: string | null;
  /** Newest first, as the server last said. */
  payments: PaymentRecord[];
  /** Each plan's price for this account, as the server last quoted it. */
  prices: Record<PaidPlan, PriceQuote | null> | null;
  status: SyncStatus;
  /** Plain words for 'offline' and 'error'. */
  message: string | null;

  signIn: (session: AccountSession) => void;
  /** The server refreshed the sign-in: keep the newest token, nothing else changes. */
  updateToken: (token: string) => void;
  /** Forgets the sign-in on this device. Subscriptions stay. */
  clear: () => void;
  markSynced: (version: number, hash: string) => void;
  setPayments: (payments: PaymentRecord[]) => void;
  setPrices: (prices: Record<PaidPlan, PriceQuote | null> | null) => void;
  setStatus: (status: SyncStatus, message?: string | null) => void;
}

export const useAccountStore = create<AccountState>()(
  persist(
    (set) => ({
      session: null,
      syncedVersion: null,
      syncedHash: null,
      syncedAt: null,
      payments: [],
      prices: null,
      status: 'idle',
      message: null,

      signIn: (session) =>
        set({
          session,
          syncedVersion: null,
          syncedHash: null,
          syncedAt: null,
          payments: [],
          prices: null,
          status: 'idle',
          message: null,
        }),
      clear: () =>
        set({
          session: null,
          syncedVersion: null,
          syncedHash: null,
          syncedAt: null,
          payments: [],
          prices: null,
          status: 'idle',
          message: null,
        }),
      markSynced: (version, hash) =>
        set({
          syncedVersion: version,
          syncedHash: hash,
          syncedAt: new Date().toISOString(),
          status: 'saved',
          message: null,
        }),
      updateToken: (token) =>
        set((state) => (state.session ? { session: { ...state.session, token } } : {})),
      setPayments: (payments) => set({ payments }),
      setPrices: (prices) => set({ prices }),
      setStatus: (status, message = null) => set({ status, message }),
    }),
    {
      name: 'subtrak-account-v1',
      storage: createJSONStorage(() => safeStateStorage),
      partialize: (state) => ({
        session: state.session,
        syncedVersion: state.syncedVersion,
        syncedHash: state.syncedHash,
        syncedAt: state.syncedAt,
        payments: state.payments,
      }),
    }
  )
);
