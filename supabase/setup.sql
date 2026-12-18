-- Subtrak on Supabase: accounts, plans from approved GCash payments, and
-- lists that sync across devices.
--
-- Run it in the Supabase dashboard: SQL Editor → New query → paste all of
-- this → Run. Running it again is safe: it creates only what is missing and
-- replaces the functions.
--
-- How it is kept safe:
-- - Every table lives in the `private` schema, which the Data API never
--   exposes. The app can't read or write a table directly.
-- - The app calls only the functions at the bottom of this file. Each one
--   checks who is asking (auth.uid()) and touches only that person's rows.
-- - Prices are worked out here from `private.settings`, never taken from
--   the app, so nobody can send a payment for less.
-- - The owner (an email in `private.admins`) sees payments and plans, and
--   when a list was last saved, never what is in anyone's list.
-- - Sign-in is Supabase Auth's email code. There are no passwords.

create schema if not exists private;
revoke all on schema private from public;

-- ─── Tables ─────────────────────────────────────────────────────────────────

-- Prices and the launch offer. One row. The admin page keeps it in step with
-- src/config/payments.ts.
create table if not exists private.settings (
  id boolean primary key default true check (id),
  plus_monthly integer not null default 0 check (plus_monthly between 0 and 100000),
  pro_monthly integer not null default 0 check (pro_monthly between 0 and 100000),
  offer_percent integer not null default 0 check (offer_percent between 0 and 90),
  offer_starts date,
  offer_ends date,
  -- Whose calendar "today" is: plan months start and end on the owner's days.
  time_zone text not null default 'Asia/Manila',
  updated_at timestamptz not null default now(),
  check (offer_ends is null or offer_starts is null or offer_ends >= offer_starts)
);
insert into private.settings (id) values (true) on conflict (id) do nothing;

-- Who may approve payments. Add the owner's email by hand (see the end).
create table if not exists private.admins (
  email text primary key check (email = lower(email) and position('@' in email) > 1)
);

create table if not exists private.payments (
  id uuid primary key default gen_random_uuid(),
  -- Null once the account is deleted; the payment stays as a tax record.
  account_id uuid references auth.users (id) on delete set null,
  email text,
  plan text not null check (plan in ('plus', 'pro')),
  -- Pesos, set here from the price that day.
  amount integer not null check (amount >= 0),
  first_month boolean not null default false,
  reference text not null check (reference ~ '^[A-Z0-9]{6,30}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason text,
  valid_until date,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
-- One payment waiting per person, and a GCash reference can only be used once.
create unique index if not exists payments_one_pending on private.payments (account_id) where status = 'pending';
create unique index if not exists payments_reference_once on private.payments (reference) where status <> 'rejected';
create index if not exists payments_account on private.payments (account_id, created_at desc);

-- Each approved payment buys one month: a period with a first and last day.
create table if not exists private.plan_periods (
  id bigint generated always as identity primary key,
  account_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('plus', 'pro')),
  starts_on date not null,
  ends_on date not null,
  payment_id uuid references private.payments (id) on delete set null,
  check (ends_on >= starts_on)
);
create index if not exists plan_periods_account on private.plan_periods (account_id);

-- One saved list per person. `version` goes up by one on every save, so two
-- devices can't overwrite each other without seeing it.
create table if not exists private.lists (
  account_id uuid primary key references auth.users (id) on delete cascade,
  version integer not null check (version > 0),
  hash text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Everyone's pets for Trak on the landing page. One row holding a number:
-- nothing about who petted him. The window columns cap how fast it can grow.
create table if not exists private.trak_pets (
  id boolean primary key default true check (id),
  total bigint not null default 0 check (total >= 0),
  window_start timestamptz not null default now(),
  window_count integer not null default 0 check (window_count >= 0)
);
insert into private.trak_pets (id) values (true) on conflict (id) do nothing;

-- Locked by default: no policies, so nothing but these functions gets in.
alter table private.settings enable row level security;
alter table private.admins enable row level security;
alter table private.payments enable row level security;
alter table private.plan_periods enable row level security;
alter table private.lists enable row level security;
alter table private.trak_pets enable row level security;
revoke all on all tables in schema private from public;

-- ─── Helpers (not callable from the app) ────────────────────────────────────

create or replace function private.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone (select s.time_zone from private.settings s where s.id))::date
$$;

-- The account calling, or "signed out".
create or replace function private.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from auth.users u where u.id = v_uid) then
    raise sqlstate 'PT401' using message = 'You’re signed out. Sign in again.';
  end if;
  return v_uid;
end $$;

create or replace function private.is_admin() returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1
    from auth.users u
    join private.admins a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  )
$$;

-- The last day an unbroken run of these plans covers, from today; null if
-- none covers today. A month that starts the day after another ends joins it.
create or replace function private.coverage_end(p_account uuid, p_plans text[], p_today date) returns date
language plpgsql stable set search_path = '' as $$
declare
  v_end date;
  v_next date;
begin
  select max(p.ends_on) into v_end
  from private.plan_periods p
  where p.account_id = p_account and p.plan = any (p_plans)
    and p.starts_on <= p_today and p_today <= p.ends_on;
  if v_end is null then
    return null;
  end if;
  loop
    select max(p.ends_on) into v_next
    from private.plan_periods p
    where p.account_id = p_account and p.plan = any (p_plans)
      and p.starts_on <= v_end + 1 and p.ends_on > v_end;
    exit when v_next is null;
    v_end := v_next;
  end loop;
  return v_end;
end $$;

-- The best plan today: Pro over Plus, through the end of its unbroken run.
create or replace function private.current_grant(p_account uuid, p_today date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_end date;
begin
  v_end := private.coverage_end(p_account, array['pro'], p_today);
  if v_end is not null then
    return jsonb_build_object('plan', 'pro', 'validUntil', v_end);
  end if;
  v_end := private.coverage_end(p_account, array['plus'], p_today);
  if v_end is not null then
    return jsonb_build_object('plan', 'plus', 'validUntil', v_end);
  end if;
  return null;
end $$;

create or replace function private.last_ended(p_account uuid, p_today date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('plan', p.plan, 'on', p.ends_on)
  from private.plan_periods p
  where p.account_id = p_account and p.ends_on < p_today
  order by p.ends_on desc
  limit 1
$$;

-- When a newly approved month starts. Pro starts today (or after Pro already
-- paid for); Plus starts after everything already paid for, so a Pro month
-- is never cut short by a cheaper one.
create or replace function private.next_period_start(p_account uuid, p_plan text, p_today date) returns date
language sql stable set search_path = '' as $$
  select coalesce(
    private.coverage_end(
      p_account,
      case when p_plan = 'pro' then array['pro'] else array['plus', 'pro'] end,
      p_today
    ) + 1,
    p_today
  )
$$;

-- What one month of a plan costs this account today: the monthly price, or the
-- launch offer's first-month price on a first purchase. Null when the plan isn't
-- on sale. The app shows this exact amount, and submit_payment records it.
create or replace function private.quote(p_account uuid, p_plan text, p_today date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  s private.settings;
  v_monthly integer;
  v_first boolean;
begin
  select * into s from private.settings where id;
  v_monthly := case p_plan when 'plus' then s.plus_monthly when 'pro' then s.pro_monthly end;
  if coalesce(v_monthly, 0) <= 0 then
    return null;
  end if;
  v_first :=
    not exists (
      select 1 from private.payments p where p.account_id = p_account and p.status <> 'rejected'
    )
    and s.offer_starts is not null and s.offer_ends is not null
    and p_today between s.offer_starts and s.offer_ends
    and s.offer_percent between 1 and 90;
  return jsonb_build_object(
    'monthly', v_monthly,
    'amount', case when v_first then round(v_monthly * (100 - s.offer_percent) / 100.0)::integer else v_monthly end,
    'firstMonth', v_first
  );
end $$;

create or replace function private.price_for(
  p_account uuid, p_plan text, p_today date,
  out amount integer, out first_month boolean
)
language plpgsql stable set search_path = '' as $$
declare
  q jsonb := private.quote(p_account, p_plan, p_today);
begin
  if q is null then
    raise sqlstate 'PT400' using message = 'That plan isn’t on sale right now.';
  end if;
  amount := (q->>'amount')::integer;
  first_month := (q->>'firstMonth')::boolean;
end $$;

create or replace function private.payment_json(p private.payments) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id,
    'plan', p.plan,
    'amount', p.amount,
    'reference', p.reference,
    'status', p.status,
    'createdAt', p.created_at,
    'decidedAt', p.decided_at,
    'reason', p.reason,
    'validUntil', p.valid_until
  )
$$;

revoke all on all functions in schema private from public;

-- ─── What the app calls ─────────────────────────────────────────────────────

create or replace function public.get_account() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_today date := private.today();
  v_grant jsonb := private.current_grant(v_uid, v_today);
  u record;
begin
  select id, email, created_at into u from auth.users where id = v_uid;
  return jsonb_build_object(
    'account', jsonb_build_object('id', u.id, 'email', u.email, 'createdAt', u.created_at),
    'grant', v_grant,
    'ended', case when v_grant is null then private.last_ended(v_uid, v_today) end,
    'paidBefore', exists (
      select 1 from private.payments p where p.account_id = v_uid and p.status <> 'rejected'
    ),
    'prices', jsonb_build_object(
      'plus', private.quote(v_uid, 'plus', v_today),
      'pro', private.quote(v_uid, 'pro', v_today)
    ),
    'payments', coalesce((
      select jsonb_agg(private.payment_json(p) order by p.created_at desc)
      from private.payments p
      where p.id in (
        select q.id from private.payments q
        where q.account_id = v_uid
        order by q.created_at desc
        limit 10
      )
    ), '[]'::jsonb),
    'list', (
      select jsonb_build_object('version', l.version, 'hash', l.hash, 'updatedAt', l.updated_at)
      from private.lists l
      where l.account_id = v_uid
    )
  );
end $$;

create or replace function public.submit_payment(p_plan text, p_reference text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_reference text := upper(regexp_replace(coalesce(p_reference, ''), '[\s-]', '', 'g'));
  v_price record;
  v_row private.payments;
begin
  if p_plan is null or p_plan not in ('plus', 'pro') then
    raise sqlstate 'PT400' using message = 'Pick Plus or Pro.';
  end if;
  if v_reference !~ '^[A-Z0-9]{6,30}$' then
    raise sqlstate 'PT400' using
      message = 'Enter the reference number from your GCash receipt, like 1234 567 890123.';
  end if;
  -- One at a time, so the checks below can't race each other.
  perform pg_advisory_xact_lock(hashtext('subtrak.payments'));
  if exists (select 1 from private.payments p where p.account_id = v_uid and p.status = 'pending') then
    raise sqlstate 'PT409' using message = 'You already have a payment waiting to be checked.';
  end if;
  if exists (select 1 from private.payments p where p.reference = v_reference and p.status <> 'rejected') then
    raise sqlstate 'PT409' using message = 'That reference number was already sent.';
  end if;
  select * into v_price from private.price_for(v_uid, p_plan, private.today());
  insert into private.payments (account_id, email, plan, amount, first_month, reference)
  select v_uid, lower(u.email), p_plan, v_price.amount, v_price.first_month, v_reference
  from auth.users u where u.id = v_uid
  returning * into v_row;
  return private.payment_json(v_row);
end $$;

create or replace function public.get_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('version', l.version, 'hash', l.hash, 'updatedAt', l.updated_at, 'data', l.data)
  from private.lists l
  where l.account_id = private.require_user()
$$;

create or replace function public.put_list(p_data jsonb, p_hash text, p_base_version integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
  v_current integer;
  v_row private.lists;
begin
  -- One save per account at a time, even for the very first save.
  perform pg_advisory_xact_lock(hashtext('subtrak.lists:' || v_uid::text));
  select l.version into v_current from private.lists l where l.account_id = v_uid;
  if v_current is distinct from p_base_version then
    raise sqlstate 'PT409' using message = 'Your list changed on another device.';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object'
     or jsonb_typeof(p_data -> 'subscriptions') is distinct from 'array' then
    raise sqlstate 'PT400' using message = 'That list couldn’t be read.';
  end if;
  if octet_length(p_data::text) > 2000000 then
    raise sqlstate 'PT413' using message = 'That list is too big to save.';
  end if;
  insert into private.lists as l (account_id, version, hash, data, updated_at)
  values (v_uid, coalesce(v_current, 0) + 1, left(coalesce(p_hash, ''), 64), p_data, now())
  on conflict (account_id) do update
    set version = excluded.version, hash = excluded.hash, data = excluded.data, updated_at = excluded.updated_at
  returning * into v_row;
  return jsonb_build_object('version', v_row.version, 'hash', v_row.hash, 'updatedAt', v_row.updated_at);
end $$;

-- Deletes the sign-in and the saved list. Payments stay, without the email,
-- as tax records.
create or replace function public.delete_my_account() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_user();
begin
  update private.payments set email = null where account_id = v_uid;
  delete from private.lists where account_id = v_uid;
  delete from private.plan_periods where account_id = v_uid;
  delete from auth.users where id = v_uid;
end $$;

-- ─── What the owner's admin page calls ──────────────────────────────────────

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := private.today();
begin
  if not private.is_admin() then
    raise sqlstate 'PT403' using message = 'Only the owner can see this.';
  end if;
  return jsonb_build_object(
    'payments', coalesce((
      select jsonb_agg(
        private.payment_json(p) || jsonb_build_object('email', p.email, 'firstMonth', p.first_month)
        order by p.created_at desc
      )
      from private.payments p
      where p.id in (select q.id from private.payments q order by q.created_at desc limit 300)
    ), '[]'::jsonb),
    'accounts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'email', u.email,
          'createdAt', u.created_at,
          'grant', private.current_grant(u.id, v_today),
          -- When the list was saved, never what is in it.
          'listSavedAt', (select l.updated_at from private.lists l where l.account_id = u.id)
        )
        order by u.created_at desc
      )
      from auth.users u
    ), '[]'::jsonb),
    'settings', (select to_jsonb(s) - 'id' from private.settings s where s.id)
  );
end $$;

create or replace function public.admin_decide_payment(p_id uuid, p_decision text, p_reason text default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v private.payments;
  v_from date;
  v_until date;
begin
  if not private.is_admin() then
    raise sqlstate 'PT403' using message = 'Only the owner can do this.';
  end if;
  select * into v from private.payments where id = p_id for update;
  if not found then
    raise sqlstate 'PT404' using message = 'That payment is gone.';
  end if;
  if v.status <> 'pending' then
    raise sqlstate 'PT409' using message = 'That payment was already checked.';
  end if;
  if p_decision = 'reject' then
    update private.payments
    set status = 'rejected',
        decided_at = now(),
        reason = left(coalesce(nullif(btrim(p_reason), ''), 'We couldn’t find this payment in GCash.'), 140)
    where id = p_id
    returning * into v;
  elsif p_decision = 'approve' then
    if v.account_id is null then
      raise sqlstate 'PT409' using message = 'That account was deleted. Refund the payment in GCash.';
    end if;
    v_from := private.next_period_start(v.account_id, v.plan, private.today());
    v_until := (v_from + interval '1 month')::date - 1;
    insert into private.plan_periods (account_id, plan, starts_on, ends_on, payment_id)
    values (v.account_id, v.plan, v_from, v_until, v.id);
    update private.payments
    set status = 'approved', decided_at = now(), valid_until = v_until
    where id = p_id
    returning * into v;
  else
    raise sqlstate 'PT400' using message = 'Choose approve or reject.';
  end if;
  return private.payment_json(v);
end $$;

-- Keeps the server's prices in step with src/config/payments.ts.
create or replace function public.admin_set_prices(
  p_plus integer, p_pro integer, p_offer_percent integer, p_offer_starts date, p_offer_ends date
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise sqlstate 'PT403' using message = 'Only the owner can do this.';
  end if;
  if p_plus is null or p_pro is null or p_plus not between 0 and 100000 or p_pro not between 0 and 100000 then
    raise sqlstate 'PT400' using message = 'Prices must be whole pesos from 0 to 100000.';
  end if;
  if coalesce(p_offer_percent, 0) not between 0 and 90 then
    raise sqlstate 'PT400' using message = 'The offer must be between 0 and 90 percent off.';
  end if;
  if p_offer_starts is not null and p_offer_ends is not null and p_offer_ends < p_offer_starts then
    raise sqlstate 'PT400' using message = 'The offer must end on or after the day it starts.';
  end if;
  update private.settings
  set plus_monthly = p_plus,
      pro_monthly = p_pro,
      offer_percent = coalesce(p_offer_percent, 0),
      offer_starts = p_offer_starts,
      offer_ends = p_offer_ends,
      updated_at = now()
  where id;
  return (select to_jsonb(s) - 'id' from private.settings s where s.id);
end $$;

-- Lets the app and the admin page check the setup ran. Reveals nothing.
create or replace function public.subtrak_health() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('ok', true, 'schema', 1)
$$;

-- Pets for Trak from the landing page. Anyone may call it, signed in or not:
-- it takes a number and nothing else, and returns everyone's new total.
-- At most 30 a call and 1,200 a minute from everyone together, so a script
-- can't run the count up fast. 0 just reads the total.
create or replace function public.pet_trak(p_pets integer default 0) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  wanted integer := least(greatest(coalesce(p_pets, 0), 0), 30);
  counter private.trak_pets;
begin
  if wanted = 0 then
    return (select t.total from private.trak_pets t where t.id);
  end if;
  select * into counter from private.trak_pets t where t.id for update;
  if counter.window_start < now() - interval '1 minute' then
    counter.window_start := now();
    counter.window_count := 0;
  end if;
  wanted := least(wanted, greatest(1200 - counter.window_count, 0));
  update private.trak_pets t
  set total = t.total + wanted,
      window_start = counter.window_start,
      window_count = counter.window_count + wanted
  where t.id
  returning t.total into counter.total;
  return counter.total;
end $$;

-- ─── Who may call what ──────────────────────────────────────────────────────

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.get_account()',
    'public.submit_payment(text, text)',
    'public.get_list()',
    'public.put_list(jsonb, text, integer)',
    'public.delete_my_account()',
    'public.admin_overview()',
    'public.admin_decide_payment(uuid, text, text)',
    'public.admin_set_prices(integer, integer, integer, date, date)'
  ] loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function %s from anon', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
  revoke all on function public.pet_trak(integer) from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    grant execute on function public.subtrak_health() to anon, authenticated;
    grant execute on function public.pet_trak(integer) to anon, authenticated;
  end if;
end $$;

-- ─── Last step, by hand ─────────────────────────────────────────────────────
-- Make yourself the owner. Use the email you sign in to the admin page with:
--
--   insert into private.admins (email) values (lower('you@example.com'));
