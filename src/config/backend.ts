/**
 * Where accounts live.
 *
 * - 'practice': the practice server in `npm run admin`, on this computer. The
 *   app uses it only in development on the web (`npx expo start --web`), so a
 *   published build never shows sign-in or talks to localhost.
 * - 'off': no accounts anywhere; plans come from license keys only.
 *
 * Supabase will replace the practice server: same screens, a real server, and
 * sign-in codes sent by email. Only its public "anon" key will ever go here,
 * never the service_role key.
 */
export type BackendMode = 'off' | 'practice';

export interface BackendConfig {
  mode: BackendMode;
  /** The admin server's address (scripts/admin/server.mjs). */
  practiceUrl: string;
}

export const BACKEND_CONFIG: BackendConfig = {
  mode: 'practice',
  practiceUrl: 'http://localhost:4000',
};
