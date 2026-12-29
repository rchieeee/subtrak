import type {
  AccountSnapshot,
  AdminOverviewSnapshot,
  AdminPriceUpdate,
  AdminSettings,
  Backend,
  ListMeta,
  PaymentRecord,
  SavedList,
  SignInResult,
} from './types';
// The .ts extension lets the admin scripts (plain Node) load this file too.
import { BackendError } from './types.ts';

/**
 * Subtrak's accounts on Supabase, over plain fetch (no SDK): Supabase Auth's
 * email codes for sign-in, and the functions in supabase/setup.sql for
 * everything else. The app can't touch a table directly.
 */

export interface SupabaseSettings {
  /** The project URL, like https://abcd1234.supabase.co */
  url: string;
  /** The publishable key (sb_publishable_…) or the legacy anon key. Never a secret key. */
  publishableKey: string;
}

export interface SupabaseHooks {
  /**
   * Supabase rotates the refresh token on every refresh and treats a reused
   * one as stolen, so the newest token must replace the stored one at once.
   */
  onSessionRefreshed?: (oldToken: string, newToken: string) => void;
  now?: () => number;
  fetchImpl?: typeof fetch;
}

/** A Supabase sign-in, stored by the app as one opaque string. */
interface StoredSession {
  access: string;
  refresh: string;
  /** When the access token stops working, epoch seconds. */
  expiresAt: number;
}

const PREFIX = 'sb1:';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UNREACHABLE = 'Can’t reach Subtrak’s server. Check your connection, then try again.';
const SIGNED_OUT = 'You’re signed out. Sign in again.';
const NOT_SET_UP = 'Subtrak’s server isn’t set up yet. Run supabase/setup.sql first.';

export function encodeSession(session: StoredSession): string {
  return PREFIX + JSON.stringify(session);
}

export function decodeSession(token: string): StoredSession | null {
  if (!token.startsWith(PREFIX)) return null;
  try {
    const value = JSON.parse(token.slice(PREFIX.length)) as Partial<StoredSession>;
    if (typeof value.access !== 'string' || typeof value.refresh !== 'string') return null;
    if (typeof value.expiresAt !== 'number') return null;
    return { access: value.access, refresh: value.refresh, expiresAt: value.expiresAt };
  } catch {
    return null;
  }
}

function jwtRole(key: string): string | null {
  const part = key.split('.')[1];
  if (!part) return null;
  try {
    const json =
      typeof atob === 'function'
        ? atob(part.replace(/-/g, '+').replace(/_/g, '/'))
        : Buffer.from(part, 'base64url').toString('utf8');
    const role = (JSON.parse(json) as { role?: unknown }).role;
    return typeof role === 'string' ? role : null;
  } catch {
    return null;
  }
}

/**
 * What is wrong with these settings, or null if they can be used. Refuses any
 * key that would unlock the whole database: only a public key may ship.
 */
export function checkSupabaseSettings(settings: SupabaseSettings): string | null {
  const url = settings.url.trim();
  const key = settings.publishableKey.trim();
  if (!url || !key) return 'Add the project URL and the publishable key.';
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url)) {
    return 'The project URL should look like https://abcd1234.supabase.co';
  }
  if (key.startsWith('sb_secret_')) return 'That is a secret key. Use the publishable key (sb_publishable_…).';
  if (key.startsWith('sb_publishable_')) return null;
  const role = jwtRole(key);
  if (role === 'anon') return null;
  if (role) return `That key has the "${role}" role. Use the publishable key (sb_publishable_…).`;
  return 'That doesn’t look like a Supabase publishable key (sb_publishable_…).';
}

interface Reply {
  status: number;
  data: unknown;
}

function messageOf(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const value = data as Record<string, unknown>;
  for (const field of ['message', 'msg', 'error_description']) {
    if (typeof value[field] === 'string' && value[field]) return value[field] as string;
  }
  return null;
}

export interface SupabaseClient {
  requestCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<SignInResult>;
  signOut(token: string): Promise<void>;
  /** Calls a function from supabase/setup.sql as the signed-in person. */
  rpc<T>(token: string, fn: string, args?: Record<string, unknown>): Promise<T>;
}

export function createSupabaseClient(settings: SupabaseSettings, hooks: SupabaseHooks = {}): SupabaseClient {
  const problem = checkSupabaseSettings(settings);
  if (problem) throw new Error(problem);
  const base = settings.url.trim().replace(/\/+$/, '');
  const key = settings.publishableKey.trim();
  const now = hooks.now ?? (() => Date.now());
  const doFetch: typeof fetch = hooks.fetchImpl ?? ((input, init) => fetch(input, init));

  /** In-flight refreshes, by refresh token, so two calls never spend the same one. */
  const refreshing = new Map<string, Promise<string>>();
  /** Tokens already replaced by a refresh, so a caller holding an old one uses the new one. */
  const replaced = new Map<string, string>();

  async function request(path: string, body: unknown, access?: string): Promise<Reply> {
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        method: 'POST',
        headers: {
          apikey: key,
          'Content-Type': 'application/json',
          ...(access ? { Authorization: `Bearer ${access}` } : {}),
        },
        body: JSON.stringify(body ?? {}),
      });
    } catch {
      throw new BackendError(0, UNREACHABLE);
    }
    const text = await res.text().catch(() => '');
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }

  const ok = (status: number) => status >= 200 && status < 300;

  function sessionFrom(data: unknown, fallbackRefresh?: string): StoredSession | null {
    const value = (data ?? {}) as Record<string, unknown>;
    if (typeof value.access_token !== 'string') return null;
    const refresh = typeof value.refresh_token === 'string' ? value.refresh_token : fallbackRefresh;
    if (!refresh) return null;
    const expiresAt =
      typeof value.expires_at === 'number'
        ? value.expires_at
        : Math.floor(now() / 1000) + (typeof value.expires_in === 'number' ? value.expires_in : 3600);
    return { access: value.access_token, refresh, expiresAt };
  }

  function latest(token: string): string {
    let current = token;
    for (let hops = 0; hops < 20 && replaced.has(current); hops++) current = replaced.get(current)!;
    return current;
  }

  function refresh(token: string): Promise<string> {
    const session = decodeSession(token);
    if (!session) return Promise.reject(new BackendError(401, SIGNED_OUT));
    const inFlight = refreshing.get(session.refresh);
    if (inFlight) return inFlight;
    const pending = (async () => {
      const reply = await request('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh });
      const next = ok(reply.status) ? sessionFrom(reply.data, session.refresh) : null;
      if (!next) throw new BackendError(401, SIGNED_OUT);
      const nextToken = encodeSession(next);
      replaced.set(token, nextToken);
      hooks.onSessionRefreshed?.(token, nextToken);
      return nextToken;
    })().finally(() => refreshing.delete(session.refresh));
    refreshing.set(session.refresh, pending);
    return pending;
  }

  /** Runs a request with a working access token, refreshing it first or once on a 401. */
  async function authed(token: string, run: (access: string) => Promise<Reply>): Promise<Reply> {
    let current = latest(token);
    let session = decodeSession(current);
    if (!session) throw new BackendError(401, SIGNED_OUT);
    if (session.expiresAt - 60 <= now() / 1000) {
      current = await refresh(current);
      session = decodeSession(current)!;
    }
    let reply = await run(session.access);
    if (reply.status === 401) {
      current = await refresh(current);
      session = decodeSession(current)!;
      reply = await run(session.access);
    }
    return reply;
  }

  return {
    async requestCode(email) {
      const clean = email.trim().toLowerCase();
      if (clean.length > 254 || !EMAIL_RE.test(clean)) {
        throw new BackendError(400, 'Enter an email address like name@example.com.');
      }
      const reply = await request('/auth/v1/otp', { email: clean, create_user: true });
      if (ok(reply.status)) return;
      if (reply.status === 429) {
        throw new BackendError(429, 'A code was just sent. Wait a minute before asking for another.');
      }
      throw new BackendError(reply.status, 'Couldn’t send a code right now. Try again in a minute.');
    },

    async verifyCode(email, code) {
      const clean = email.trim().toLowerCase();
      const digits = code.replace(/\s/g, '');
      const reply = await request('/auth/v1/verify', { type: 'email', email: clean, token: digits });
      const session = ok(reply.status) ? sessionFrom(reply.data) : null;
      const user = ((reply.data ?? {}) as { user?: { id?: unknown; email?: unknown } }).user;
      if (session && user && typeof user.id === 'string') {
        return {
          token: encodeSession(session),
          accountId: user.id,
          email: typeof user.email === 'string' ? user.email : clean,
        };
      }
      if (reply.status === 429) {
        throw new BackendError(429, 'Too many tries. Wait a few minutes, then ask for a new code.');
      }
      throw new BackendError(400, 'That code isn’t right or has expired. Check the newest one.');
    },

    async signOut(token) {
      // Best effort: ends this sign-in on the server too.
      await authed(token, (access) => request('/auth/v1/logout?scope=local', {}, access)).catch(() => undefined);
    },

    async rpc<T>(token: string, fn: string, args: Record<string, unknown> = {}): Promise<T> {
      const reply = await authed(token, (access) => request(`/rest/v1/rpc/${fn}`, args, access));
      if (ok(reply.status)) return reply.data as T;
      if (reply.status === 401) throw new BackendError(401, SIGNED_OUT);
      const code = (reply.data as { code?: unknown } | null)?.code;
      if (reply.status === 404 && code === 'PGRST202') throw new BackendError(404, NOT_SET_UP);
      throw new BackendError(reply.status, messageOf(reply.data) ?? 'Something went wrong. Try again.');
    },
  };
}

/** The app's accounts backend on Supabase. */
export function createSupabaseBackend(settings: SupabaseSettings, hooks: SupabaseHooks = {}): Backend {
  const client = createSupabaseClient(settings, hooks);
  return {
    kind: 'supabase',
    requestCode: (email) => client.requestCode(email),
    verifyCode: (email, code) => client.verifyCode(email, code),
    signOut: (token) => client.signOut(token),
    getAccount: (token) => client.rpc<AccountSnapshot>(token, 'get_account'),
    async deleteAccount(token) {
      await client.rpc<null>(token, 'delete_my_account');
    },
    submitPayment: (token, payment) =>
      client.rpc<PaymentRecord>(token, 'submit_payment', { p_plan: payment.plan, p_reference: payment.reference }),
    getList: async (token) => (await client.rpc<SavedList | null>(token, 'get_list')) ?? null,
    putList: (token, list) =>
      client.rpc<ListMeta>(token, 'put_list', {
        p_data: list.data,
        p_hash: list.hash,
        p_base_version: list.baseVersion,
      }),
    getAdminOverview: (token) => client.rpc<AdminOverviewSnapshot>(token, 'admin_overview'),
    decidePayment: (token, paymentId, decision, reason) =>
      client.rpc<PaymentRecord>(token, 'admin_decide_payment', {
        p_id: paymentId,
        p_decision: decision,
        p_reason: reason ?? null,
      }),
    setAdminPrices: (token, prices: AdminPriceUpdate) =>
      client.rpc<AdminSettings>(token, 'admin_set_prices', {
        p_plus: prices.plusMonthly,
        p_pro: prices.proMonthly,
        p_offer_percent: prices.offerPercent,
        p_offer_starts: prices.offerStarts || null,
        p_offer_ends: prices.offerEnds || null,
      }),
  };
}
