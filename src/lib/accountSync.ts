import { useEffect } from 'react';
import { useToast } from '../context/ToastContext';
import { useAccountStore } from '../store/useAccountStore';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import {
  ACCOUNTS_ON,
  BACKEND_KIND,
  BackendError,
  getBackend,
  onSessionRefreshed,
  type AccountSnapshot,
  type Backend,
  type PaymentRecord,
  type SyncedData,
} from './backend';
import { successFeedback } from './haptics';
import { formatFriendlyDate } from './money';
import { PLAN_NAMES } from './payments';
import { decideSync, hashSyncedData } from './sync';

/**
 * Keeps the signed-in account and this device in step: the plan from
 * approved payments, the payment list, and the saved subscription list.
 * Nothing here runs unless accounts are on (lib/backend: ACCOUNTS_ON).
 */

// Supabase rotates the refresh token on every refresh: store the new one at once.
onSessionRefreshed((oldToken, newToken) => {
  const account = useAccountStore.getState();
  if (account.session?.token === oldToken) account.updateToken(newToken);
});

export function getSyncedData(): SyncedData {
  const s = useSubscriptionStore.getState();
  return { subscriptions: s.subscriptions, homeCurrency: s.homeCurrency, paymentMethods: s.paymentMethods };
}

type ApprovedListener = (payment: PaymentRecord) => void;
const approvedListeners = new Set<ApprovedListener>();

function applySnapshot(snapshot: AccountSnapshot) {
  useSubscriptionStore.getState().setAccountPlan({
    grant: snapshot.grant,
    ended: snapshot.ended,
    paidBefore: snapshot.paidBefore,
  });
  const before = useAccountStore.getState().payments;
  for (const payment of snapshot.payments) {
    const was = before.find((p) => p.id === payment.id);
    if (was?.status === 'pending' && payment.status === 'approved') {
      approvedListeners.forEach((listener) => listener(payment));
    }
  }
  useAccountStore.getState().setPayments(snapshot.payments);
  useAccountStore.getState().setPrices(snapshot.prices ?? null);
}

function handleError(error: unknown) {
  const account = useAccountStore.getState();
  if (error instanceof BackendError && error.status === 401) {
    account.clear();
    useSubscriptionStore.getState().setAccountPlan(undefined);
    account.setStatus('error', 'You were signed out. Sign in again to keep your list saved.');
  } else if (error instanceof BackendError && error.status === 0) {
    account.setStatus('offline', error.message);
  } else {
    account.setStatus('error', error instanceof Error ? error.message : 'Something went wrong.');
  }
}

async function push(backend: Backend, token: string, baseVersion: number | null) {
  const data = getSyncedData();
  const hash = hashSyncedData(data);
  const saved = await backend.putList(token, { data, hash, baseVersion });
  useAccountStore.getState().markSynced(saved.version, hash);
}

let pulling = false;

async function pull(backend: Backend, token: string) {
  const list = await backend.getList(token);
  if (!list) return push(backend, token, null);
  pulling = true;
  try {
    useSubscriptionStore.getState().replaceSyncedData(list.data);
    useAccountStore.getState().markSynced(list.version, hashSyncedData(getSyncedData()));
  } finally {
    pulling = false;
  }
}

async function syncOnce() {
  const backend = getBackend();
  const session = useAccountStore.getState().session;
  if (!backend || !session) return;
  if (session.backend !== backend.kind) {
    // Signed in to the other server (practice vs real): that sign-in can't work here.
    throw new BackendError(401, 'You’re signed out. Sign in again.');
  }
  const snapshot = await backend.getAccount(session.token);
  applySnapshot(snapshot);
  const data = getSyncedData();
  const localHash = hashSyncedData(data);
  const { syncedVersion, syncedHash } = useAccountStore.getState();
  const action = decideSync({
    localHash,
    syncedVersion,
    syncedHash,
    remote: snapshot.list,
    localIsEmpty: data.subscriptions.length === 0,
  });
  if (action === 'push') await push(backend, session.token, snapshot.list?.version ?? null);
  else if (action === 'pull') await pull(backend, session.token);
  else if (action === 'adopt' && snapshot.list) useAccountStore.getState().markSynced(snapshot.list.version, localHash);
  else if (action === 'conflict') useAccountStore.getState().setStatus('conflict');
  else useAccountStore.getState().setStatus('saved');
}

let running: Promise<void> | null = null;
let runAgain = false;

/** Brings the account and this device in step. Calls made while one runs are merged. */
export function syncAccount(): Promise<void> {
  if (running) {
    runAgain = true;
    return running;
  }
  running = (async () => {
    try {
      let rounds = 0;
      do {
        runAgain = false;
        rounds += 1;
        try {
          await syncOnce();
        } catch (error) {
          // Another device saved in between: look again once, then let the person choose.
          if (error instanceof BackendError && error.status === 409 && rounds < 2) runAgain = true;
          else handleError(error);
        }
      } while (runAgain && rounds < 3);
    } finally {
      running = null;
    }
  })();
  return running;
}

/** After a conflict: keep this device's list (replacing the account's) or take the account's. */
export async function resolveConflict(keep: 'device' | 'account'): Promise<void> {
  const backend = getBackend();
  const session = useAccountStore.getState().session;
  if (!backend || !session) return;
  try {
    if (keep === 'account') await pull(backend, session.token);
    else {
      const snapshot = await backend.getAccount(session.token);
      await push(backend, session.token, snapshot.list?.version ?? null);
    }
  } catch (error) {
    handleError(error);
  }
}

/* ---------- Signing in and out ---------- */

function requireBackend(): Backend {
  const backend = getBackend();
  if (!backend) throw new BackendError(0, 'Accounts aren’t available in this version of Subtrak.');
  return backend;
}

export async function requestSignInCode(email: string): Promise<void> {
  await requireBackend().requestCode(email.trim());
}

export async function completeSignIn(email: string, code: string): Promise<void> {
  const result = await requireBackend().verifyCode(email.trim(), code.trim());
  useAccountStore.getState().signIn({
    email: result.email,
    accountId: result.accountId,
    token: result.token,
    backend: BACKEND_KIND,
  });
  await syncAccount();
}

/** Signs out here. The list stays on this device; the account's plan stops applying here. */
export async function signOutAccount(): Promise<void> {
  const token = useAccountStore.getState().session?.token;
  useAccountStore.getState().clear();
  useSubscriptionStore.getState().setAccountPlan(undefined);
  if (token) await getBackend()?.signOut(token).catch(() => undefined);
}

/** Deletes the account on the server first; only then forgets it here. */
export async function deleteAccountEverywhere(): Promise<void> {
  const token = useAccountStore.getState().session?.token;
  if (!token) return;
  await requireBackend().deleteAccount(token);
  useAccountStore.getState().clear();
  useSubscriptionStore.getState().setAccountPlan(undefined);
}

export async function sendPayment(plan: PaymentRecord['plan'], reference: string): Promise<PaymentRecord> {
  const token = useAccountStore.getState().session?.token;
  if (!token) throw new BackendError(401, 'Sign in first.');
  const payment = await requireBackend().submitPayment(token, { plan, reference });
  await syncAccount();
  return payment;
}

/* ---------- Running in the background ---------- */

/**
 * Mounted once in app/_layout. Syncs on sign-in, shortly after each change,
 * when the tab comes back, and every minute (every 5 seconds while a payment
 * waits to be checked, so approval shows up quickly).
 */
export function useAccountSync(): void {
  const token = useAccountStore((s) => s.session?.token);
  const hydrated = useSubscriptionStore((s) => s.hasHydrated);
  const waiting = useAccountStore((s) => s.payments.some((p) => p.status === 'pending'));
  const { showToast } = useToast();

  useEffect(() => {
    const listener: ApprovedListener = (payment) => {
      successFeedback();
      showToast({
        message: `Subtrak ${PLAN_NAMES[payment.plan]} is on`,
        detail: payment.validUntil
          ? `Until ${formatFriendlyDate(payment.validUntil, { weekday: true })}`
          : undefined,
        tone: 'success',
      });
    };
    approvedListeners.add(listener);
    return () => {
      approvedListeners.delete(listener);
    };
  }, [showToast]);

  useEffect(() => {
    if (!ACCOUNTS_ON || !token || !hydrated) return undefined;
    void syncAccount();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useSubscriptionStore.subscribe((state, prev) => {
      if (pulling) return;
      if (
        state.subscriptions !== prev.subscriptions ||
        state.homeCurrency !== prev.homeCurrency ||
        state.paymentMethods !== prev.paymentMethods
      ) {
        clearTimeout(timer);
        timer = setTimeout(() => void syncAccount(), 1500);
      }
    });
    const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
    const interval = setInterval(() => {
      if (visible()) void syncAccount();
    }, waiting ? 5000 : 60000);
    const onVisible = () => {
      if (visible()) void syncAccount();
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      unsubscribe();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token, hydrated, waiting]);
}
