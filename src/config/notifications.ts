/**
 * Public Web Push configuration for installed iPhone Home Screen & Desktop PWAs.
 *
 * Only the PUBLIC VAPID key belongs here. The matching VAPID private key stays
 * strictly in your Supabase Edge Function secrets (`VAPID_PRIVATE_KEY`) — never
 * in this repo or client bundle.
 *
 * Leave empty until you deploy `supabase/functions/send-renewal-push` and run
 * `supabase/push-setup.sql`; while empty, Subtrak honestly uses Calendar (.ics)
 * reminders on web/iOS and local `expo-notifications` on Android/iOS native builds.
 */
export interface WebPushConfig {
  vapidPublicKey: string;
}

export const WEB_PUSH_CONFIG: WebPushConfig = {
  vapidPublicKey: '',
};

export function isWebPushConfigured(): boolean {
  return WEB_PUSH_CONFIG.vapidPublicKey.trim().length > 20;
}
