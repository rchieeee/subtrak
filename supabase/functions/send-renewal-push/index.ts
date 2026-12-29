// Supabase Edge Function: dispatches scheduled Web Push renewal alerts
// (with direct billing/cancellation URLs) to installed iOS Home Screen & Desktop PWAs.
//
// Deploy:
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
//   supabase functions deploy send-renewal-push --no-verify-jwt
// Schedule via pg_cron every 15 minutes (authenticated with a CRON_SECRET header).

import { createClient } from 'jsr:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:support@subtrak.app';
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';

Deno.serve(async (req) => {
  if (CRON_SECRET && req.headers.get('x-cron-secret') !== CRON_SECRET) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }
  if (!SUPABASE_URL || !SERVICE_ROLE || !VAPID_PUBLIC || !VAPID_PRIVATE) {
    return new Response(JSON.stringify({ error: 'Missing push configuration secrets' }), {
      status: 500,
    });
  }

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { db: { schema: 'private' } });

  const { data: rows, error } = await admin.rpc('claim_due_push_alerts', { p_limit: 100 });
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  let sent = 0;
  let removed = 0;

  for (const row of rows ?? []) {
    const payload = JSON.stringify({
      title: row.title,
      body: row.body,
      subId: row.sub_id,
      cancelUrl: row.cancel_url ?? null,
    });
    try {
      await webpush.sendNotification(
        {
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        },
        payload
      );
      sent += 1;
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        await admin.from('push_subscriptions').delete().eq('endpoint', row.endpoint);
        removed += 1;
      }
    }
  }

  return new Response(JSON.stringify({ sent, removed }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
