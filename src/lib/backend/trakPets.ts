/**
 * Everyone's pet count, kept in Supabase (public.pet_trak in setup.sql).
 *
 * The request carries only a number of pets: no account, cookie, device id or
 * page address. It goes out only after someone pets Trak.
 */
import { BACKEND_CONFIG } from '../../config/backend';
import { PetsUnavailable } from '../petSender';
import { checkSupabaseSettings } from './supabase';

const settings = BACKEND_CONFIG.supabase;

/** False when there is no Supabase project to keep the shared count in. */
export const SHARED_PETS_ON =
  BACKEND_CONFIG.mode === 'supabase' && checkSupabaseSettings(settings) === null;

/** Adds `count` pets (0 just reads) and returns everyone's total. */
export async function sendPets(count: number, keepalive = false): Promise<number> {
  if (!SHARED_PETS_ON) throw new PetsUnavailable(true);
  const base = settings.url.trim().replace(/\/+$/, '');
  let response: Response;
  try {
    response = await fetch(`${base}/rest/v1/rpc/pet_trak`, {
      method: 'POST',
      headers: { apikey: settings.publishableKey.trim(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_pets: count }),
      keepalive,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new PetsUnavailable(false);
  }
  // 404: setup.sql hasn't been run again since pets were added. 401/403: not allowed.
  if (response.status === 404 || response.status === 401 || response.status === 403) {
    throw new PetsUnavailable(true);
  }
  if (!response.ok) throw new PetsUnavailable(false);
  const total: unknown = await response.json().catch(() => null);
  if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) throw new PetsUnavailable(false);
  return total;
}
