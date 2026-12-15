import { BACKEND_CONFIG } from '../../config/backend';
import { createPracticeBackend } from './practice';
import type { Backend } from './types';

export * from './types';

/**
 * Accounts are on only where they can really work: the practice server is
 * reachable from the web app in development on the same computer. Published
 * builds (and phones in Expo Go, which can't see this computer's localhost)
 * get no sign-in at all rather than one that can't succeed.
 *
 * EXPO_OS is filled in by Expo's Babel preset at build time; reading it
 * instead of Platform keeps this file loadable in plain Node (the tests).
 */
export const ACCOUNTS_ON: boolean =
  BACKEND_CONFIG.mode === 'practice' &&
  typeof __DEV__ !== 'undefined' &&
  __DEV__ &&
  process.env.EXPO_OS === 'web';

/** True while accounts are the practice stand-in, so screens can say so. */
export const IS_PRACTICE = ACCOUNTS_ON && BACKEND_CONFIG.mode === 'practice';

let backend: Backend | null = null;

export function getBackend(): Backend | null {
  if (!ACCOUNTS_ON) return null;
  backend ??= createPracticeBackend(BACKEND_CONFIG.practiceUrl);
  return backend;
}
