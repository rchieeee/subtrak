import { BACKEND_CONFIG } from '../../config/backend';
import { createPracticeBackend } from './practice';
import { checkSupabaseSettings, createSupabaseBackend } from './supabase';
import type { Backend } from './types';

export * from './types';

const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

/** Why Supabase can't be used yet, or null when its settings are good. */
export const SUPABASE_PROBLEM: string | null =
  BACKEND_CONFIG.mode === 'supabase' ? checkSupabaseSettings(BACKEND_CONFIG.supabase) : null;

/**
 * Accounts are on only where they can really work:
 * - practice: the web app in development on this computer, which can reach
 *   the practice server. Published builds and phones never see it.
 * - supabase: once its settings are good; in published builds only after
 *   `publicSignIn` is switched on (real sign-in emails and a privacy page).
 *
 * EXPO_OS is filled in by Expo's Babel preset at build time; reading it
 * instead of Platform keeps this file loadable in plain Node (the tests).
 */
export const ACCOUNTS_ON: boolean =
  BACKEND_CONFIG.mode === 'practice'
    ? isDev && process.env.EXPO_OS === 'web'
    : BACKEND_CONFIG.mode === 'supabase'
      ? SUPABASE_PROBLEM === null && (BACKEND_CONFIG.publicSignIn || isDev)
      : false;

/** True while accounts are the practice stand-in, so screens can say so. */
export const IS_PRACTICE = ACCOUNTS_ON && BACKEND_CONFIG.mode === 'practice';

/** Which server a sign-in made now belongs to. */
export const BACKEND_KIND: Backend['kind'] = BACKEND_CONFIG.mode === 'supabase' ? 'supabase' : 'practice';

type RefreshListener = (oldToken: string, newToken: string) => void;
let refreshListener: RefreshListener | null = null;

/** Called with each refreshed sign-in, so the newest token is stored at once. */
export function onSessionRefreshed(listener: RefreshListener): void {
  refreshListener = listener;
}

/**
 * True when Supabase settings are configured and valid, even before
 * `publicSignIn` turns buyer accounts on for everyone. Used by `/app/admin`
 * so the owner can test sign-in and manage buyers from a phone safely.
 */
export const OWNER_SUPABASE_READY: boolean =
  BACKEND_CONFIG.mode === 'supabase' && SUPABASE_PROBLEM === null;

let backend: Backend | null = null;
let ownerBackend: Backend | null = null;

export function getBackend(): Backend | null {
  if (!ACCOUNTS_ON) return null;
  backend ??=
    BACKEND_CONFIG.mode === 'supabase'
      ? createSupabaseBackend(BACKEND_CONFIG.supabase, {
          onSessionRefreshed: (oldToken, newToken) => refreshListener?.(oldToken, newToken),
        })
      : createPracticeBackend(BACKEND_CONFIG.practiceUrl);
  return backend;
}

/**
 * Returns the Supabase backend for the owner dashboard (`/app/admin`), reusing
 * the shared singleton when `ACCOUNTS_ON` is true so refresh tokens never diverge.
 */
export function getOwnerBackend(): Backend | null {
  if (!OWNER_SUPABASE_READY) return null;
  if (ACCOUNTS_ON && BACKEND_CONFIG.mode === 'supabase') {
    return getBackend();
  }
  ownerBackend ??= createSupabaseBackend(BACKEND_CONFIG.supabase, {
    onSessionRefreshed: (oldToken, newToken) => refreshListener?.(oldToken, newToken),
  });
  return ownerBackend;
}
