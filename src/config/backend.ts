/**
 * Where accounts live.
 *
 * - 'supabase': real accounts. Sign-in codes are emailed by Supabase Auth and
 *   everything else goes through the functions in supabase/setup.sql. Only the
 *   project URL and its publishable key go here, never a secret or
 *   service_role key (lib/backend/supabase.ts refuses them).
 * - 'practice': the practice server in `npm run admin`, on this computer. The
 *   app uses it only in development on the web (`npx expo start --web`).
 * - 'off': no accounts anywhere; plans come from license keys only.
 */
export type BackendMode = 'off' | 'practice' | 'supabase';

export interface BackendConfig {
  mode: BackendMode;
  /** The admin server's address (scripts/admin/server.mjs). */
  practiceUrl: string;
  supabase: {
    /** Project Settings → Data API → Project URL, like https://abcd1234.supabase.co */
    url: string;
    /** Project Settings → API Keys → Publishable key (sb_publishable_…). */
    publishableKey: string;
  };
  /**
   * Show sign-in in published builds too. Leave false until Supabase sends
   * sign-in emails through your own email account (custom SMTP) and the
   * privacy page is up; until then sign-in shows only in development.
   */
  publicSignIn: boolean;
}

export const BACKEND_CONFIG: BackendConfig = {
  mode: 'supabase',
  practiceUrl: 'http://localhost:4000',
  supabase: {
    url: 'https://hzqkfojridutynwggwhz.supabase.co',
    // Publishable by design: it only reaches what setup.sql opens up.
    publishableKey: 'sb_publishable_wsBiffcjLlVJaqTtFHJCOg_gji8ucWc',
  },
  publicSignIn: false,
};
