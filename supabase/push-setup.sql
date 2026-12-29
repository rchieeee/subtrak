-- Optional Web Push add-on for installed iPhone Home Screen & Desktop PWAs.
--
-- Run AFTER supabase/setup.sql in Supabase SQL Editor if you want automatic
-- Web Push renewal alerts with clickable billing-page links on iOS/Desktop PWAs.
-- Security follows the same rules as setup.sql:
--   - Tables live in `private` with RLS enabled and zero direct access.
--   - Authenticated users can only manage their own push subscriptions/alerts.
--   - The Edge Function (`supabase/functions/send-renewal-push`) uses
--     SUPABASE_SERVICE_ROLE_KEY + VAPID_PRIVATE_KEY stored strictly in
--     Supabase Function Secrets (never in the app repo).

create table if not exists private.push_subscriptions (
  id bigint generated always as identity primary key,
  account_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  updated_at timestamptz not null default now(),
  unique (account_id, endpoint)
);

create table if not exists private.push_alerts (
  id bigint generated always as identity primary key,
  account_id uuid not null references auth.users (id) on delete cascade,
  sub_id text not null,
  service_name text not null,
  title text not null,
  body text not null,
  cancel_url text check (cancel_url is null or cancel_url ~* '^https?://'),
  fire_at timestamptz not null,
  sent_at timestamptz
);
create index if not exists push_alerts_due on private.push_alerts (fire_at) where sent_at is null;
create index if not exists push_alerts_account on private.push_alerts (account_id);

alter table private.push_subscriptions enable row level security;
alter table private.push_alerts enable row level security;
revoke all on table private.push_subscriptions, private.push_alerts from public;

create or replace function public.upsert_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
begin
  if p_endpoint is null or p_endpoint !~* '^https://' or length(p_endpoint) > 1000 then
    raise sqlstate 'PT400' using message = 'Invalid push endpoint.';
  end if;
  if coalesce(length(p_p256dh), 0) < 10 or coalesce(length(p_auth), 0) < 10 then
    raise sqlstate 'PT400' using message = 'Invalid push keys.';
  end if;
  insert into private.push_subscriptions (account_id, endpoint, p256dh, auth, updated_at)
  values (v_uid, p_endpoint, p_p256dh, p_auth, now())
  on conflict (account_id, endpoint) do update
    set p256dh = excluded.p256dh,
        auth = excluded.auth,
        updated_at = now();
end $$;

create or replace function public.delete_push_subscription(p_endpoint text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
begin
  delete from private.push_subscriptions
  where account_id = v_uid and endpoint = p_endpoint;
end $$;

create or replace function public.sync_push_alerts(p_alerts jsonb) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_count integer := 0;
begin
  if p_alerts is null or jsonb_typeof(p_alerts) <> 'array' then
    raise sqlstate 'PT400' using message = 'Alerts must be a list.';
  end if;

  delete from private.push_alerts where account_id = v_uid and sent_at is null;

  insert into private.push_alerts (account_id, sub_id, service_name, title, body, cancel_url, fire_at)
  select
    v_uid,
    left(coalesce(item->>'sub_id', ''), 80),
    left(coalesce(item->>'service_name', ''), 80),
    left(coalesce(item->>'title', ''), 120),
    left(coalesce(item->>'body', ''), 240),
    case
      when (item->>'cancel_url') ~* '^https?://' then left(item->>'cancel_url', 500)
      else null
    end,
    (item->>'fire_at')::timestamptz
  from jsonb_array_elements(p_alerts) with ordinality as t(item, ord)
  where ord <= 60
    and item ? 'fire_at'
    and (item->>'fire_at')::timestamptz > now() - interval '5 minutes';

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Service-role helper invoked only by the send-renewal-push Edge Function.
create or replace function private.claim_due_push_alerts(p_limit integer default 100)
returns table (
  alert_id bigint,
  sub_id text,
  title text,
  body text,
  cancel_url text,
  endpoint text,
  p256dh text,
  auth text
)
language sql volatile security definer set search_path = '' as $$
  with due as (
    select a.id
    from private.push_alerts a
    where a.sent_at is null and a.fire_at <= now()
    order by a.fire_at asc
    limit greatest(1, least(coalesce(p_limit, 100), 200))
    for update skip locked
  ),
  marked as (
    update private.push_alerts a
    set sent_at = now()
    from due
    where a.id = due.id
    returning a.*
  )
  select
    m.id as alert_id,
    m.sub_id,
    m.title,
    m.body,
    m.cancel_url,
    s.endpoint,
    s.p256dh,
    s.auth
  from marked m
  join private.push_subscriptions s on s.account_id = m.account_id
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.upsert_push_subscription(text, text, text)',
    'public.delete_push_subscription(text)',
    'public.sync_push_alerts(jsonb)'
  ] loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function %s from anon', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
  revoke all on function private.claim_due_push_alerts(integer) from public;
end $$;
