import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { PaymentRecord } from '../lib/backend/types';
import { safeStateStorage } from './useSubscriptionStore';

export interface AccountSession {
  email: string;
  accountId: string;
  /** Sent with each request. Stored on this device only, like any app's sign-in. */
  token: string;
  /** Which server signed in, so a practice sign-in never meets a real server. */
  backend: 'practice';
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
  status: SyncStatus;
  /** Plain words for 'offline' and 'error'. */
  message: string | null;

  signIn: (session: AccountSession) => void;
  /** Forgets the sign-in on this device. Subscriptions stay. */
  clear: () => void;
  markSynced: (version: number, hash: string) => void;
  setPayments: (payments: PaymentRecord[]) => void;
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
      status: 'idle',
      message: null,

      signIn: (session) =>
        set({
          session,
          syncedVersion: null,
          syncedHash: null,
          syncedAt: null,
          payments: [],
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
      setPayments: (payments) => set({ payments }),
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
