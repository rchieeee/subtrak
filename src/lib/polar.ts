import type { PolarConfig, PolarEnvironment } from '../config/polar';

/**
 * Polar license keys, checked from the app itself through the public
 * customer-portal endpoints (no access token):
 * https://polar.sh/docs/features/benefits/validate-license-keys
 *
 * The check runs on the device, so a determined person could patch it out.
 * That trade-off is accepted: Subtrak has no server and no accounts.
 */

const API_BASE: Record<PolarEnvironment, string> = {
  sandbox: 'https://sandbox-api.polar.sh',
  production: 'https://api.polar.sh',
};

const PORTAL_BASE: Record<PolarEnvironment, string> = {
  sandbox: 'https://sandbox.polar.sh',
  production: 'https://polar.sh',
};

const TIMEOUT_MS = 15000;

/** Pro can be bought only once the public Polar values are filled in. */
export function isProOnSale(config: PolarConfig): boolean {
  return config.organizationId.trim().length > 0 && config.checkoutUrl.trim().length > 0;
}

export function getCustomerPortalUrl(config: PolarConfig): string | null {
  const slug = config.organizationSlug.trim();
  return slug ? `${PORTAL_BASE[config.environment]}/${slug}/portal` : null;
}

/** People paste keys with spaces or line breaks around them. */
export function normalizeLicenseKey(input: string): string {
  return input.replace(/\s+/g, '');
}

export type ActivationError =
  /** No key like that exists for this organization. */
  | 'not_found'
  /** The key is real but already used on every allowed device. */
  | 'limit_reached'
  /** Revoked (for example refunded), disabled or expired. */
  | 'not_permitted'
  /** Polar could not be reached: offline, blocked, or timed out. */
  | 'network'
  | 'unknown';

export type ActivationResult =
  | { ok: true; activationId: string | null; expiresAt: string | null }
  | { ok: false; error: ActivationError };

export type ValidationResult = 'valid' | 'invalid' | 'network';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

async function post(
  fetchImpl: FetchLike,
  config: PolarConfig,
  path: string,
  body: Record<string, unknown>
): Promise<Response | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
  try {
    return await fetchImpl(`${API_BASE[config.environment]}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...body, organization_id: config.organizationId }),
      signal: controller?.signal,
    });
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readExpiry(obj: Record<string, unknown> | null): string | null {
  const value = obj?.expires_at;
  return typeof value === 'string' ? value : null;
}

/**
 * Claims one of the key's device slots for this device, then reports what
 * happened in words the UI can explain. Keys without an activation limit are
 * accepted after a plain validation.
 */
export async function activateLicenseKey(
  rawKey: string,
  label: string,
  config: PolarConfig,
  fetchImpl: FetchLike = fetch
): Promise<ActivationResult> {
  const key = normalizeLicenseKey(rawKey);
  if (!key) return { ok: false, error: 'not_found' };

  const res = await post(fetchImpl, config, '/v1/customer-portal/license-keys/activate', {
    key,
    label: label.slice(0, 100),
  });
  if (!res) return { ok: false, error: 'network' };

  if (res.ok) {
    const body = await readJson(res);
    const id = typeof body?.id === 'string' ? body.id : null;
    if (!id) return { ok: false, error: 'unknown' };
    const licenseKey = (body?.license_key ?? null) as Record<string, unknown> | null;
    return { ok: true, activationId: id, expiresAt: readExpiry(licenseKey) };
  }

  if (res.status === 404 || res.status === 422) return { ok: false, error: 'not_found' };

  if (res.status === 403) {
    // 403 covers three cases; a plain validation tells them apart.
    const check = await post(fetchImpl, config, '/v1/customer-portal/license-keys/validate', {
      key,
    });
    if (!check) return { ok: false, error: 'network' };
    if (!check.ok) return { ok: false, error: 'not_permitted' };
    const body = await readJson(check);
    const limit = body?.limit_activations;
    if (typeof limit === 'number' && limit > 0) return { ok: false, error: 'limit_reached' };
    // The benefit has no activation limit: a valid key is enough.
    return { ok: true, activationId: null, expiresAt: readExpiry(body) };
  }

  return { ok: false, error: 'unknown' };
}

/** Re-checks a key this device already activated (for example after a refund). */
export async function validateLicenseKey(
  rawKey: string,
  activationId: string | null,
  config: PolarConfig,
  fetchImpl: FetchLike = fetch
): Promise<ValidationResult> {
  const body: Record<string, unknown> = { key: normalizeLicenseKey(rawKey) };
  if (activationId) body.activation_id = activationId;
  const res = await post(fetchImpl, config, '/v1/customer-portal/license-keys/validate', body);
  if (!res) return 'network';
  if (res.ok) return 'valid';
  if (res.status === 404) return 'invalid';
  // 5xx, rate limits and the like: try again later rather than take Pro away.
  return 'network';
}

/** Frees this device's slot so the key can be used on another device. */
export async function deactivateLicenseKey(
  rawKey: string,
  activationId: string,
  config: PolarConfig,
  fetchImpl: FetchLike = fetch
): Promise<'ok' | 'not_found' | 'network'> {
  const res = await post(fetchImpl, config, '/v1/customer-portal/license-keys/deactivate', {
    key: normalizeLicenseKey(rawKey),
    activation_id: activationId,
  });
  if (!res) return 'network';
  if (res.ok) return 'ok';
  // 422: Polar can't match the key or activation at all, so there is no slot to free.
  if (res.status === 404 || res.status === 422) return 'not_found';
  return 'network';
}

/** Days between license re-checks while the app is in use. */
export const LICENSE_RECHECK_DAYS = 7;

export function isLicenseCheckDue(lastCheckedAt: string, now: Date = new Date()): boolean {
  const last = new Date(lastCheckedAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= LICENSE_RECHECK_DAYS * 24 * 60 * 60 * 1000;
}

/** The buy button's words; says exactly what tapping it costs. */
export function getBuyLabel(config: PolarConfig): string {
  const price = config.priceLabel.trim();
  if (!price) return 'Buy Pro';
  if (config.billing === 'monthly') return `Subscribe for ${price} a month`;
  if (config.billing === 'yearly') return `Subscribe for ${price} a year`;
  return `Buy Pro for ${price}`;
}

/** One line under the buy button about how the charge works. */
export function getBillingNote(config: PolarConfig): string {
  if (config.billing === 'once') return 'Paid once. It isn’t a subscription.';
  const every = config.billing === 'monthly' ? 'month' : 'year';
  return `Renews every ${every} until you cancel in Polar’s customer portal.`;
}

/** The price in words, e.g. "$4.99, paid once". Null until a price is set. */
export function getPriceInWords(config: PolarConfig): string | null {
  const price = config.priceLabel.trim();
  if (!price || !isProOnSale(config)) return null;
  if (config.billing === 'monthly') return `${price} a month`;
  if (config.billing === 'yearly') return `${price} a year`;
  return `${price}, paid once`;
}
