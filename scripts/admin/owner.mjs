/**
 * The owner's own sign-in to Supabase, for the admin page: checking payments
 * and keeping the server's prices in step with src/config/payments.ts.
 *
 * - The owner signs in with an emailed code, like any buyer. Being the owner
 *   is decided by Supabase (private.admins), not by this page.
 * - The sign-in is kept next to the signing secret, outside the project, and
 *   never sent to the browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import { BACKEND_CONFIG } from '../../src/config/backend.ts';
import { checkSupabaseSettings, createSupabaseClient } from '../../src/lib/backend/supabase.ts';
import { BackendError } from '../../src/lib/backend/types.ts';
import { DIR, UserError, readPaymentConfig } from '../lib/keys.mjs';

export const OWNER_FILE = path.join(DIR, 'supabase-owner-session.json');
export const SUPABASE_ON = BACKEND_CONFIG.mode === 'supabase';
const PROBLEM = SUPABASE_ON ? checkSupabaseSettings(BACKEND_CONFIG.supabase) : null;
/** Published builds offer sign-in, so buyers send their GCash reference in the app. */
export const ACCOUNTS_PUBLIC = SUPABASE_ON && !PROBLEM && BACKEND_CONFIG.publicSignIn === true;

export class OwnerError extends UserError {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readSession() {
  try {
    const value = JSON.parse(fs.readFileSync(OWNER_FILE, 'utf8'));
    return typeof value?.token === 'string' ? value : null;
  } catch {
    return null;
  }
}

function writeSession(session) {
  fs.mkdirSync(DIR, { recursive: true });
  const temp = `${OWNER_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(session), { mode: 0o600 });
  fs.renameSync(temp, OWNER_FILE);
}

const clearSession = () => fs.rmSync(OWNER_FILE, { force: true });

let client = null;
function getClient() {
  if (!SUPABASE_ON) throw new OwnerError(400, 'Accounts aren’t on Supabase yet. Set mode: \'supabase\' in src/config/backend.ts.');
  if (PROBLEM) throw new OwnerError(400, PROBLEM);
  client ??= createSupabaseClient(BACKEND_CONFIG.supabase, {
    // Supabase rotates the refresh token: keep the newest one.
    onSessionRefreshed: (_old, next) => {
      const session = readSession();
      if (session) writeSession({ ...session, token: next });
    },
  });
  return client;
}

/** Turns the client's errors into ones the admin server answers with. */
async function plain(run) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof BackendError) throw new OwnerError(error.status || 502, error.message);
    throw error;
  }
}

export const ownerRequestCode = (email) => plain(() => getClient().requestCode(String(email ?? '')));

export function ownerVerify(email, code) {
  return plain(async () => {
    const result = await getClient().verifyCode(String(email ?? ''), String(code ?? ''));
    try {
      await getClient().rpc(result.token, 'admin_overview');
    } catch (error) {
      await getClient().signOut(result.token).catch(() => undefined);
      if (error instanceof BackendError && error.status === 403) {
        throw new OwnerError(
          403,
          `${result.email} isn’t the owner yet. In Supabase’s SQL Editor, run: insert into private.admins (email) values ('${result.email.toLowerCase()}');`
        );
      }
      throw error;
    }
    writeSession({ email: result.email, token: result.token });
    // Supabase starts with no prices: give it the app's, so it sells what the app shows.
    const prices = await supabaseSetPrices(await readPaymentConfig());
    return { email: result.email, pricesSynced: prices.synced };
  });
}

export async function ownerSignOut() {
  const session = readSession();
  clearSession();
  if (session && client) await client.signOut(session.token).catch(() => undefined);
  return { signedOut: true };
}

/** Payments and accounts from Supabase, in the same shape as the practice server's. */
export async function supabaseOverview() {
  const base = {
    kind: 'supabase',
    signedIn: false,
    ownerEmail: null,
    problem: PROBLEM,
    notice: null,
    payments: [],
    accounts: [],
    codes: [],
  };
  if (PROBLEM) return base;
  const session = readSession();
  if (!session) return base;
  try {
    const data = await getClient().rpc(session.token, 'admin_overview');
    return {
      ...base,
      signedIn: true,
      ownerEmail: session.email,
      payments: data.payments,
      accounts: data.accounts,
      settings: data.settings,
      pricesMatch: pricesMatch(data.settings, await readPaymentConfig()),
    };
  } catch (error) {
    if (error instanceof BackendError && (error.status === 401 || error.status === 403)) {
      clearSession();
      return {
        ...base,
        notice:
          error.status === 403
            ? `${session.email} isn’t listed as the owner in Supabase anymore.`
            : 'Your owner sign-in ended. Sign in again.',
      };
    }
    const message = error instanceof Error ? error.message : 'Couldn’t reach Supabase.';
    return { ...base, signedIn: true, ownerEmail: session.email, problem: message };
  }
}

export function supabaseDecide(id, decision, reason) {
  const session = readSession();
  if (!session) throw new OwnerError(401, 'Sign in as the owner first (Accounts, below).');
  return plain(() =>
    getClient().rpc(session.token, 'admin_decide_payment', { p_id: id, p_decision: decision, p_reason: reason ?? null })
  );
}

/** The app's prices and offer, as admin_set_prices takes them. */
function priceArgs(values) {
  return {
    p_plus: values.monthlyPrice.plus,
    p_pro: values.monthlyPrice.pro,
    p_offer_percent: values.launchOffer.percentOff || 0,
    p_offer_starts: values.launchOffer.startsOn || null,
    p_offer_ends: values.launchOffer.endsOn || null,
  };
}

/** True when Supabase charges what src/config/payments.ts lists. */
export function pricesMatch(settings, config) {
  if (!settings) return false;
  const want = priceArgs(config);
  return (
    settings.plus_monthly === want.p_plus &&
    settings.pro_monthly === want.p_pro &&
    settings.offer_percent === want.p_offer_percent &&
    (settings.offer_starts ?? null) === want.p_offer_starts &&
    (settings.offer_ends ?? null) === want.p_offer_ends
  );
}

/** Copies prices and the offer to the server, so it charges what the app shows. */
export async function supabaseSetPrices(values) {
  const session = readSession();
  if (!session) return { synced: false, reason: 'Sign in as the owner (Accounts, below) so the server charges these prices too.' };
  try {
    await getClient().rpc(session.token, 'admin_set_prices', priceArgs(values));
    return { synced: true };
  } catch (error) {
    return { synced: false, reason: error instanceof Error ? error.message : 'Couldn’t reach Supabase.' };
  }
}
