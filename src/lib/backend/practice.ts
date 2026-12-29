import type {
  AccountSnapshot,
  Backend,
  ListMeta,
  PaymentRecord,
  SavedList,
  SignInResult,
} from './types';
import { BackendError } from './types';

const UNREACHABLE =
  'Can’t reach the practice server. Run npm run admin on this computer, then try again.';

/** The practice server in `npm run admin` (scripts/admin/practice.mjs). */
export function createPracticeBackend(baseUrl: string): Backend {
  async function call<T>(
    method: string,
    path: string,
    options: { token?: string; body?: unknown } = {}
  ): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/mock-api${path}`, {
        method,
        headers: {
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
          ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      throw new BackendError(0, UNREACHABLE);
    }
    if (res.status === 204) return undefined as T;
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new BackendError(res.status, data.error || 'Something went wrong. Try again.');
    return data as T;
  }

  return {
    kind: 'practice',
    async requestCode(email) {
      await call('POST', '/auth/code', { body: { email } });
    },
    verifyCode: (email, code) => call<SignInResult>('POST', '/auth/verify', { body: { email, code } }),
    async signOut(token) {
      await call('POST', '/auth/signout', { token });
    },
    getAccount: (token) => call<AccountSnapshot>('GET', '/account', { token }),
    async deleteAccount(token) {
      await call('DELETE', '/account', { token });
    },
    submitPayment: (token, payment) =>
      call<PaymentRecord>('POST', '/payments', { token, body: payment }),
    getList: async (token) => (await call<{ list: SavedList | null }>('GET', '/list', { token })).list,
    putList: (token, list) => call<ListMeta>('PUT', '/list', { token, body: list }),
    async getAdminOverview() {
      throw new BackendError(403, 'Use npm run admin on this computer while in practice mode.');
    },
    async decidePayment() {
      throw new BackendError(403, 'Use npm run admin on this computer while in practice mode.');
    },
    async setAdminPrices() {
      throw new BackendError(403, 'Use npm run admin on this computer while in practice mode.');
    },
  };
}
