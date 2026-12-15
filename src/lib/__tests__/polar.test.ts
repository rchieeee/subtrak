/// <reference types="jest" />
import type { PolarConfig } from '../../config/polar';
import {
  activateLicenseKey,
  deactivateLicenseKey,
  getBillingNote,
  getBuyLabel,
  getCustomerPortalUrl,
  getPriceInWords,
  isLicenseCheckDue,
  isProOnSale,
  normalizeLicenseKey,
  validateLicenseKey,
} from '../polar';

const CONFIG: PolarConfig = {
  environment: 'sandbox',
  organizationId: 'org_123',
  checkoutUrl: 'https://sandbox-api.polar.sh/v1/checkout-links/polar_cl_x/redirect',
  organizationSlug: 'subtrak',
  priceLabel: '$4.99',
  billing: 'once',
  activationLimit: 3,
};

type Reply = { status: number; body?: unknown } | 'throw';

/** A fake fetch that answers each call in turn and records what was sent. */
function fakeFetch(...replies: Reply[]) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const impl = async (url: string, init?: RequestInit): Promise<Response> => {
    calls.push({ url, body: JSON.parse(String(init?.body ?? '{}')) });
    const reply = replies.shift();
    if (!reply || reply === 'throw') throw new TypeError('Failed to fetch');
    return {
      ok: reply.status >= 200 && reply.status < 300,
      status: reply.status,
      json: async () => reply.body ?? {},
    } as Response;
  };
  return { impl, calls };
}

describe('Polar config', () => {
  it('is on sale only when the organization and checkout link are filled in', () => {
    expect(isProOnSale(CONFIG)).toBe(true);
    expect(isProOnSale({ ...CONFIG, organizationId: '' })).toBe(false);
    expect(isProOnSale({ ...CONFIG, checkoutUrl: '  ' })).toBe(false);
  });

  it('points the customer portal at the right Polar environment', () => {
    expect(getCustomerPortalUrl(CONFIG)).toBe('https://sandbox.polar.sh/subtrak/portal');
    expect(getCustomerPortalUrl({ ...CONFIG, environment: 'production' })).toBe(
      'https://polar.sh/subtrak/portal'
    );
    expect(getCustomerPortalUrl({ ...CONFIG, organizationSlug: '' })).toBeNull();
  });

  it('says what the buy button costs and how it bills', () => {
    expect(getBuyLabel(CONFIG)).toBe('Buy Pro for $4.99');
    expect(getBuyLabel({ ...CONFIG, priceLabel: '' })).toBe('Buy Pro');
    expect(getBuyLabel({ ...CONFIG, billing: 'yearly', priceLabel: '$9' })).toBe(
      'Subscribe for $9 a year'
    );
    expect(getBillingNote(CONFIG)).toMatch(/paid once/i);
    expect(getBillingNote({ ...CONFIG, billing: 'monthly' })).toMatch(/every month/i);
  });

  it('strips spaces and line breaks from pasted keys', () => {
    expect(normalizeLicenseKey('  SUBTRAK-AB12\n-CD34 ')).toBe('SUBTRAK-AB12-CD34');
  });
});

describe('activateLicenseKey', () => {
  it('claims a device slot and returns its activation id', async () => {
    const { impl, calls } = fakeFetch({
      status: 200,
      body: { id: 'act_1', license_key: { expires_at: null } },
    });
    const result = await activateLicenseKey(' KEY-1 ', 'Subtrak web on Mac', CONFIG, impl);
    expect(result).toEqual({ ok: true, activationId: 'act_1', expiresAt: null });
    expect(calls[0].url).toBe(
      'https://sandbox-api.polar.sh/v1/customer-portal/license-keys/activate'
    );
    expect(calls[0].body).toEqual({
      key: 'KEY-1',
      label: 'Subtrak web on Mac',
      organization_id: 'org_123',
    });
  });

  it('never sends an access token', async () => {
    const seen: RequestInit[] = [];
    const impl = async (_url: string, init?: RequestInit) => {
      seen.push(init ?? {});
      return { ok: true, status: 200, json: async () => ({ id: 'a' }) } as Response;
    };
    await activateLicenseKey('K', 'L', CONFIG, impl);
    expect(JSON.stringify(seen[0].headers)).not.toMatch(/authorization|bearer/i);
  });

  it('reports an unknown key', async () => {
    const { impl } = fakeFetch({ status: 404 });
    expect(await activateLicenseKey('NOPE', 'L', CONFIG, impl)).toEqual({
      ok: false,
      error: 'not_found',
    });
  });

  it('tells a full key apart from a revoked one', async () => {
    const full = fakeFetch({ status: 403 }, { status: 200, body: { limit_activations: 3 } });
    expect(await activateLicenseKey('K', 'L', CONFIG, full.impl)).toEqual({
      ok: false,
      error: 'limit_reached',
    });
    expect(full.calls[1].url).toMatch(/license-keys\/validate$/);

    const revoked = fakeFetch({ status: 403 }, { status: 404 });
    expect(await activateLicenseKey('K', 'L', CONFIG, revoked.impl)).toEqual({
      ok: false,
      error: 'not_permitted',
    });
  });

  it('accepts a valid key whose benefit has no device limit', async () => {
    const { impl } = fakeFetch(
      { status: 403 },
      { status: 200, body: { limit_activations: null, expires_at: null } }
    );
    expect(await activateLicenseKey('K', 'L', CONFIG, impl)).toEqual({
      ok: true,
      activationId: null,
      expiresAt: null,
    });
  });

  it('reports a network failure instead of a bad key', async () => {
    const { impl } = fakeFetch('throw');
    expect(await activateLicenseKey('K', 'L', CONFIG, impl)).toEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('validateLicenseKey', () => {
  it('sends the activation id and reads the answer', async () => {
    const ok = fakeFetch({ status: 200, body: { status: 'granted' } });
    expect(await validateLicenseKey('K', 'act_1', CONFIG, ok.impl)).toBe('valid');
    expect(ok.calls[0].body).toEqual({
      key: 'K',
      activation_id: 'act_1',
      organization_id: 'org_123',
    });

    expect(await validateLicenseKey('K', null, CONFIG, fakeFetch({ status: 404 }).impl)).toBe(
      'invalid'
    );
  });

  it('keeps Pro when Polar is down or unreachable', async () => {
    expect(await validateLicenseKey('K', null, CONFIG, fakeFetch({ status: 503 }).impl)).toBe(
      'network'
    );
    expect(await validateLicenseKey('K', null, CONFIG, fakeFetch('throw').impl)).toBe('network');
  });
});

describe('deactivateLicenseKey', () => {
  it('frees the slot, and treats an already-gone activation as freed', async () => {
    expect(await deactivateLicenseKey('K', 'act_1', CONFIG, fakeFetch({ status: 204 }).impl)).toBe(
      'ok'
    );
    expect(
      await deactivateLicenseKey('K', 'act_1', CONFIG, fakeFetch({ status: 404 }).impl)
    ).toBe('not_found');
    expect(
      await deactivateLicenseKey('K', 'act_1', CONFIG, fakeFetch({ status: 422 }).impl)
    ).toBe('not_found');
    expect(await deactivateLicenseKey('K', 'act_1', CONFIG, fakeFetch('throw').impl)).toBe(
      'network'
    );
    expect(
      await deactivateLicenseKey('K', 'act_1', CONFIG, fakeFetch({ status: 503 }).impl)
    ).toBe('network');
  });
});

describe('isLicenseCheckDue', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  it('re-checks a key once a week', () => {
    expect(isLicenseCheckDue('2026-12-14T12:00:00Z', now)).toBe(false);
    expect(isLicenseCheckDue('2026-12-08T12:00:00Z', now)).toBe(true);
    expect(isLicenseCheckDue('not a date', now)).toBe(true);
  });
});

describe('getPriceInWords', () => {
  it('stays silent until Pro is on sale with a price', () => {
    expect(getPriceInWords(CONFIG)).toBe('$4.99, paid once');
    expect(getPriceInWords({ ...CONFIG, billing: 'yearly' })).toBe('$4.99 a year');
    expect(getPriceInWords({ ...CONFIG, priceLabel: '' })).toBeNull();
    expect(getPriceInWords({ ...CONFIG, checkoutUrl: '' })).toBeNull();
  });
});
