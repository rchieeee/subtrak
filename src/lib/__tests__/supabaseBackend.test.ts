/// <reference types="jest" />
import { BACKEND_CONFIG } from '../../config/backend';
import {
  checkSupabaseSettings,
  createSupabaseBackend,
  decodeSession,
  encodeSession,
} from '../backend/supabase';
import { BackendError } from '../backend/types';

const URL = 'https://abcd1234.supabase.co';
const KEY = 'sb_publishable_test123';

const jwt = (payload: object) =>
  `e30.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;

interface Call {
  path: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** A pretend Supabase: answers by path, records every request. */
function fakeServer(routes: Record<string, (body: Record<string, unknown>, headers: Record<string, string>) => [number, unknown]>) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const path = url.slice(URL.length);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ path, headers, body });
    const route = Object.keys(routes).find((r) => path.startsWith(r));
    if (!route) throw new Error(`no route for ${path}`);
    const [status, data] = routes[route](body, headers);
    return { status, text: async () => (data === undefined ? '' : JSON.stringify(data)) } as Response;
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const NOW = 1_800_000_000_000; // ms
const fresh = (access = 'access-1', refresh = 'refresh-1', inSeconds = 3600) =>
  encodeSession({ access, refresh, expiresAt: NOW / 1000 + inSeconds });

describe('checkSupabaseSettings', () => {
  it('accepts a publishable key or a legacy anon key', () => {
    expect(checkSupabaseSettings({ url: URL, publishableKey: KEY })).toBeNull();
    expect(checkSupabaseSettings({ url: URL, publishableKey: jwt({ role: 'anon' }) })).toBeNull();
  });

  it('refuses any key that unlocks the whole database', () => {
    expect(checkSupabaseSettings({ url: URL, publishableKey: 'sb_secret_abc' })).toMatch(/secret key/);
    expect(checkSupabaseSettings({ url: URL, publishableKey: jwt({ role: 'service_role' }) })).toMatch(/service_role/);
    expect(() => createSupabaseBackend({ url: URL, publishableKey: 'sb_secret_abc' })).toThrow(/secret/);
  });

  it('asks for a real project URL', () => {
    expect(checkSupabaseSettings({ url: 'abcd.example.com', publishableKey: KEY })).toMatch(/project URL/);
    expect(checkSupabaseSettings({ url: '', publishableKey: '' })).toMatch(/Add the project URL/);
  });

  it('the committed config never holds a secret key', () => {
    const { publishableKey } = BACKEND_CONFIG.supabase;
    if (publishableKey) {
      expect(checkSupabaseSettings(BACKEND_CONFIG.supabase)).toBeNull();
    }
    expect(publishableKey.startsWith('sb_secret_')).toBe(false);
  });
});

describe('signing in', () => {
  it('asks Supabase to email a code, without calling it for a bad address', async () => {
    const server = fakeServer({ '/auth/v1/otp': () => [200, {}] });
    const backend = createSupabaseBackend({ url: URL, publishableKey: KEY }, { fetchImpl: server.fetchImpl });
    await expect(backend.requestCode('not-an-email')).rejects.toMatchObject({ status: 400 });
    expect(server.calls).toHaveLength(0);
    await backend.requestCode('  Ana@Example.com ');
    expect(server.calls[0].body).toEqual({ email: 'ana@example.com', create_user: true });
    expect(server.calls[0].headers.apikey).toBe(KEY);
  });

  it('says to wait when codes were asked for too fast', async () => {
    const server = fakeServer({ '/auth/v1/otp': () => [429, { msg: 'rate limit' }] });
    const backend = createSupabaseBackend({ url: URL, publishableKey: KEY }, { fetchImpl: server.fetchImpl });
    await expect(backend.requestCode('ana@example.com')).rejects.toThrow(/Wait a minute/);
  });

  it('turns a right code into a stored sign-in', async () => {
    const server = fakeServer({
      '/auth/v1/verify': (body) =>
        body.token === '123456'
          ? [200, { access_token: 'a', refresh_token: 'r', expires_at: 1900000000, user: { id: 'u1', email: 'ana@example.com' } }]
          : [403, { msg: 'Token has expired or is invalid' }],
    });
    const backend = createSupabaseBackend({ url: URL, publishableKey: KEY }, { fetchImpl: server.fetchImpl });
    await expect(backend.verifyCode('ana@example.com', '000000')).rejects.toThrow(/isn’t right or has expired/);
    const result = await backend.verifyCode('ana@example.com', '123 456');
    expect(result.accountId).toBe('u1');
    expect(decodeSession(result.token)).toEqual({ access: 'a', refresh: 'r', expiresAt: 1900000000 });
    expect(server.calls[1].body).toEqual({ type: 'email', email: 'ana@example.com', token: '123456' });
  });
});

describe('calling the server', () => {
  it('sends the key and the sign-in, and reads the answer', async () => {
    const server = fakeServer({ '/rest/v1/rpc/get_account': () => [200, { grant: null, payments: [] }] });
    const backend = createSupabaseBackend(
      { url: URL, publishableKey: KEY },
      { fetchImpl: server.fetchImpl, now: () => NOW }
    );
    const account = await backend.getAccount(fresh());
    expect(account).toEqual({ grant: null, payments: [] });
    expect(server.calls[0].headers).toMatchObject({ apikey: KEY, Authorization: 'Bearer access-1' });
  });

  it('refreshes an expired sign-in first, once, and hands the new token back to be stored', async () => {
    let refreshes = 0;
    const server = fakeServer({
      '/auth/v1/token': (body) => {
        refreshes += 1;
        expect(body).toEqual({ refresh_token: 'refresh-1' });
        return [200, { access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 3600 }];
      },
      '/rest/v1/rpc/': (_body, headers) =>
        headers.Authorization === 'Bearer access-2' ? [200, null] : [401, { message: 'JWT expired' }],
    });
    const stored: string[] = [];
    const backend = createSupabaseBackend(
      { url: URL, publishableKey: KEY },
      { fetchImpl: server.fetchImpl, now: () => NOW, onSessionRefreshed: (_old, next) => stored.push(next) }
    );
    const expired = fresh('access-1', 'refresh-1', -10);
    await Promise.all([backend.getList(expired), backend.getAccount(expired)]);
    expect(refreshes).toBe(1);
    expect(stored).toHaveLength(1);
    expect(decodeSession(stored[0])).toMatchObject({ access: 'access-2', refresh: 'refresh-2' });
    // A caller still holding the old token uses the new one, without refreshing again.
    await backend.getList(expired);
    expect(refreshes).toBe(1);
  });

  it('refreshes and retries once when the server says the sign-in ran out', async () => {
    let first = true;
    const server = fakeServer({
      '/auth/v1/token': () => [200, { access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 3600 }],
      '/rest/v1/rpc/get_list': (_body, headers) => {
        if (first && headers.Authorization === 'Bearer access-1') {
          first = false;
          return [401, { message: 'JWT expired' }];
        }
        return [200, { version: 3, hash: 'h', updatedAt: 'x', data: { subscriptions: [] } }];
      },
    });
    const backend = createSupabaseBackend({ url: URL, publishableKey: KEY }, { fetchImpl: server.fetchImpl, now: () => NOW });
    const list = await backend.getList(fresh());
    expect(list?.version).toBe(3);
  });

  it('signs out when the sign-in can’t be refreshed', async () => {
    const server = fakeServer({
      '/auth/v1/token': () => [400, { error: 'invalid_grant' }],
      '/rest/v1/rpc/': () => [401, {}],
    });
    const backend = createSupabaseBackend({ url: URL, publishableKey: KEY }, { fetchImpl: server.fetchImpl, now: () => NOW });
    await expect(backend.getAccount(fresh('a', 'r', -5))).rejects.toMatchObject({ status: 401 });
    await expect(backend.getAccount('not-a-session')).rejects.toMatchObject({ status: 401 });
  });

  it('passes on the server’s own plain words and status', async () => {
    const server = fakeServer({
      '/rest/v1/rpc/put_list': () => [409, { code: 'PT409', message: 'Your list changed on another device.' }],
      '/rest/v1/rpc/submit_payment': () => [404, { code: 'PGRST202', message: 'Could not find the function' }],
    });
    const backend = createSupabaseBackend({ url: URL, publishableKey: KEY }, { fetchImpl: server.fetchImpl, now: () => NOW });
    const put = backend.putList(fresh(), { data: { subscriptions: [], homeCurrency: 'PHP', paymentMethods: [] }, hash: 'h', baseVersion: 1 });
    await expect(put).rejects.toMatchObject({ status: 409, message: 'Your list changed on another device.' });
    expect(server.calls[0].body).toEqual({
      p_data: { subscriptions: [], homeCurrency: 'PHP', paymentMethods: [] },
      p_hash: 'h',
      p_base_version: 1,
    });
    await expect(backend.submitPayment(fresh(), { plan: 'plus', reference: '123456' })).rejects.toThrow(/isn’t set up yet/);
  });

  it('says so when the server can’t be reached', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    const backend = createSupabaseBackend({ url: URL, publishableKey: KEY }, { fetchImpl, now: () => NOW });
    const error = await backend.getAccount(fresh()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BackendError);
    expect((error as BackendError).status).toBe(0);
  });
});

describe('owner admin RPCs', () => {
  it('loads overview, approves/rejects payments, and updates prices via authenticated RPCs', async () => {
    const server = fakeServer({
      '/rest/v1/rpc/admin_overview': () => [
        200,
        {
          payments: [],
          accounts: [],
          settings: {
            plus_monthly: 49,
            pro_monthly: 99,
            offer_percent: 0,
            offer_starts: null,
            offer_ends: null,
            time_zone: 'Asia/Manila',
            updated_at: '2026-12-29T00:00:00Z',
          },
        },
      ],
      '/rest/v1/rpc/admin_decide_payment': () => [
        200,
        {
          id: 'p1',
          plan: 'plus',
          amount: 49,
          reference: '123456',
          status: 'rejected',
          createdAt: '2026-12-29T00:00:00Z',
          decidedAt: '2026-12-29T01:00:00Z',
          reason: 'Not in GCash',
          validUntil: null,
        },
      ],
      '/rest/v1/rpc/admin_set_prices': () => [
        200,
        {
          plus_monthly: 49,
          pro_monthly: 99,
          offer_percent: 40,
          offer_starts: '2027-01-01',
          offer_ends: '2027-01-15',
          time_zone: 'Asia/Manila',
          updated_at: '2026-12-29T01:00:00Z',
        },
      ],
    });
    const backend = createSupabaseBackend(
      { url: URL, publishableKey: KEY },
      { fetchImpl: server.fetchImpl, now: () => NOW }
    );

    const overview = await backend.getAdminOverview(fresh());
    expect(overview.settings?.plus_monthly).toBe(49);

    const decided = await backend.decidePayment(fresh(), 'p1', 'reject', 'Not in GCash');
    expect(decided.status).toBe('rejected');
    expect(server.calls[1].body).toEqual({
      p_id: 'p1',
      p_decision: 'reject',
      p_reason: 'Not in GCash',
    });

    const settings = await backend.setAdminPrices(fresh(), {
      plusMonthly: 49,
      proMonthly: 99,
      offerPercent: 40,
      offerStarts: '2027-01-01',
      offerEnds: '2027-01-15',
    });
    expect(settings.offer_percent).toBe(40);
    expect(server.calls[2].body).toEqual({
      p_plus: 49,
      p_pro: 99,
      p_offer_percent: 40,
      p_offer_starts: '2027-01-01',
      p_offer_ends: '2027-01-15',
    });
  });

  it('surfaces 403 when a non-owner tries to call admin_overview', async () => {
    const server = fakeServer({
      '/rest/v1/rpc/admin_overview': () => [403, { code: 'PT403', message: 'Only the owner can see this.' }],
    });
    const backend = createSupabaseBackend(
      { url: URL, publishableKey: KEY },
      { fetchImpl: server.fetchImpl, now: () => NOW }
    );
    await expect(backend.getAdminOverview(fresh())).rejects.toMatchObject({
      status: 403,
      message: 'Only the owner can see this.',
    });
  });
});
