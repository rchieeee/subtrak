/**
 * Runs supabase/setup.sql in PGlite (Postgres compiled to WebAssembly) with
 * stand-ins for what Supabase provides (auth.users, auth.uid(), the anon and
 * authenticated roles), then checks what each kind of caller can and can't do.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { addDaysToDate, addMonthsToDate } from '../../src/lib/license.ts';
import { currentGrant, nextPeriod } from '../admin/practice.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SETUP = fs.readFileSync(path.join(ROOT, 'supabase/setup.sql'), 'utf8');

/** What Supabase has before setup.sql runs, reduced to what the setup uses. */
const SUPABASE_STANDINS = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    email_confirmed_at timestamptz,
    created_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`;

let db;
let today;
const users = {};

/** Runs SQL as a role, signed in as `userId` (or signed out), the way the Data API does. */
async function as(role, userId, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
    const result = await tx.query(sql, params);
    return result.rows;
  });
}
const call = async (who, fn, args = '', params = []) =>
  (await as('authenticated', users[who], `select public.${fn}(${args}) as r`, params))[0].r;

/** The SQLSTATE an awaited call fails with (PostgREST turns PTnnn into HTTP status nnn). */
async function failsWith(promise, code, message) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    if (message) assert.match(error.message, message);
    return true;
  });
}

async function addUser(name, email, confirmed = true) {
  const { rows } = await db.query(
    `insert into auth.users (email, email_confirmed_at) values ($1, ${confirmed ? 'now()' : 'null'}) returning id`,
    [email]
  );
  users[name] = rows[0].id;
}

before(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STANDINS);
  await db.exec(SETUP);
  await db.exec(SETUP); // running it twice must be safe
  await addUser('owner', 'owner@example.com');
  await addUser('ana', 'ana@example.com');
  await addUser('ben', 'ben@example.com');
  await addUser('unconfirmed', 'owner2@example.com', false);
  await db.exec(`insert into private.admins (email) values ('owner@example.com'), ('owner2@example.com')`);
  today = (await db.query(`select private.today()::text as d`)).rows[0].d;
});

after(async () => {
  await db?.close();
});

describe('who can reach what', () => {
  test('nobody but the functions can read the tables', async () => {
    await failsWith(as('authenticated', users.ana, 'select * from private.payments'), '42501');
    await failsWith(as('anon', null, 'select * from private.lists'), '42501');
  });

  test('signed-out visitors can only check the setup', async () => {
    const rows = await as('anon', null, 'select public.subtrak_health() as r');
    assert.deepEqual(rows[0].r, { ok: true, schema: 1 });
    await failsWith(as('anon', null, 'select public.get_account()'), '42501');
    await failsWith(as('anon', null, `select public.put_list('{}'::jsonb, '', null)`), '42501');
  });

  test('a request without a signed-in person is told to sign in', async () => {
    await failsWith(as('authenticated', null, 'select public.get_account()'), 'PT401', /signed out/);
  });

  test('only a confirmed owner email can use the admin functions', async () => {
    await failsWith(call('ana', 'admin_overview'), 'PT403');
    await failsWith(call('unconfirmed', 'admin_overview'), 'PT403');
    const overview = await call('owner', 'admin_overview');
    assert.ok(Array.isArray(overview.accounts));
  });
});

describe('petting Trak', () => {
  const pet = async (role, pets) =>
    Number((await as(role, role === 'anon' ? null : users.ana, 'select public.pet_trak($1) as r', [pets]))[0].r);

  test('anyone can pet him, signed in or not, and 0 only reads', async () => {
    const start = await pet('anon', 0);
    assert.equal(await pet('anon', 3), start + 3);
    assert.equal(await pet('authenticated', 2), start + 5);
    assert.equal(await pet('anon', 0), start + 5);
  });

  test('a call adds at most 30, and never takes pets away', async () => {
    const start = await pet('anon', 0);
    assert.equal(await pet('anon', 500), start + 30);
    assert.equal(await pet('anon', -40), start + 30);
    assert.equal(await pet('anon', null), start + 30);
  });

  test('everyone together adds at most 1,200 a minute', async () => {
    await db.exec(`update private.trak_pets set window_start = now(), window_count = 1190 where id`);
    const start = await pet('anon', 0);
    assert.equal(await pet('anon', 30), start + 10);
    assert.equal(await pet('anon', 30), start + 10);
    await db.exec(`update private.trak_pets set window_start = now() - interval '61 seconds' where id`);
    assert.equal(await pet('anon', 30), start + 40);
  });

  test('the count itself stays out of reach', async () => {
    await failsWith(as('anon', null, 'select * from private.trak_pets'), '42501');
    await failsWith(as('anon', null, 'update private.trak_pets set total = 0'), '42501');
  });
});

describe('a new account', () => {
  test('starts with no plan, no payments and no list', async () => {
    const account = await call('ana', 'get_account');
    assert.equal(account.account.email, 'ana@example.com');
    assert.equal(account.account.id, users.ana);
    assert.equal(account.grant, null);
    assert.equal(account.ended, null);
    assert.equal(account.paidBefore, false);
    assert.deepEqual(account.payments, []);
    assert.equal(account.list, null);
    // No prices set yet: the app is told before anyone pays.
    assert.deepEqual(account.prices, { plus: null, pro: null });
  });

  test('can’t pay for a plan that isn’t on sale', async () => {
    await failsWith(call('ana', 'submit_payment', `'plus', '1234567890'`), 'PT400', /isn’t on sale/);
  });
});

describe('payments and plans', () => {
  test('the owner sets prices and a launch offer that runs today', async () => {
    await failsWith(
      call('ana', 'admin_set_prices', `49, 99, 40, $1::date, $2::date`, [today, today]),
      'PT403'
    );
    await failsWith(
      call('owner', 'admin_set_prices', `49, 99, 95, null, null`),
      'PT400',
      /between 0 and 90/
    );
    const settings = await call(
      'owner',
      'admin_set_prices',
      `49, 99, 40, $1::date, $2::date`,
      [addDaysToDate(today, -1), addDaysToDate(today, 13)]
    );
    assert.equal(settings.plus_monthly, 49);
    assert.equal(settings.offer_percent, 40);
  });

  test('the app is quoted exactly what a payment will record', async () => {
    const { prices } = await call('ana', 'get_account');
    assert.deepEqual(prices.plus, { monthly: 49, amount: 29, firstMonth: true }); // 49 at 40% off, rounded
    assert.deepEqual(prices.pro, { monthly: 99, amount: 59, firstMonth: true });
  });

  test('a first payment gets the offer price, set by the server', async () => {
    await failsWith(call('ana', 'submit_payment', `'gold', '1234567890'`), 'PT400', /Plus or Pro/);
    await failsWith(call('ana', 'submit_payment', `'plus', 'abc'`), 'PT400', /reference number/);
    const quoted = (await call('ana', 'get_account')).prices.plus.amount;
    const payment = await call('ana', 'submit_payment', `'plus', $1`, ['1234 567-890123']);
    assert.equal(payment.amount, quoted);
    assert.equal(payment.amount, 29);
    assert.equal(payment.reference, '1234567890123');
    assert.equal(payment.status, 'pending');
    assert.equal((await call('ana', 'get_account')).paidBefore, true);
  });

  test('one payment waits at a time, and a reference is used once', async () => {
    await failsWith(call('ana', 'submit_payment', `'pro', '5555555555'`), 'PT409', /waiting/);
    await failsWith(call('ben', 'submit_payment', `'plus', '1234567890123'`), 'PT409', /already sent/);
  });

  test('approving gives a month that ends the day before the same date next month', async () => {
    const [{ id }] = await as('postgres', null, `select id from private.payments where reference = '1234567890123'`);
    await failsWith(call('ana', 'admin_decide_payment', `$1::uuid, 'approve'`, [id]), 'PT403');
    const decided = await call('owner', 'admin_decide_payment', `$1::uuid, 'approve'`, [id]);
    const until = addDaysToDate(addMonthsToDate(today, 1), -1);
    assert.equal(decided.status, 'approved');
    assert.equal(decided.validUntil, until);
    await failsWith(call('owner', 'admin_decide_payment', `$1::uuid, 'approve'`, [id]), 'PT409');
    const account = await call('ana', 'get_account');
    assert.deepEqual(account.grant, { plan: 'plus', validUntil: until });
  });

  test('a second month costs full price and starts the day after the first ends', async () => {
    assert.deepEqual((await call('ana', 'get_account')).prices.plus, { monthly: 49, amount: 49, firstMonth: false });
    const payment = await call('ana', 'submit_payment', `'plus', 'REF2000001'`);
    assert.equal(payment.amount, 49);
    const decided = await call('owner', 'admin_decide_payment', `$1::uuid, 'approve'`, [payment.id]);
    const firstEnd = addDaysToDate(addMonthsToDate(today, 1), -1);
    const secondStart = addDaysToDate(firstEnd, 1);
    assert.equal(decided.validUntil, addDaysToDate(addMonthsToDate(secondStart, 1), -1));
  });

  test('Pro starts today, even with Plus already paid ahead', async () => {
    const payment = await call('ana', 'submit_payment', `'pro', 'PRO0000001'`);
    const decided = await call('owner', 'admin_decide_payment', `$1::uuid, 'approve'`, [payment.id]);
    assert.equal(decided.validUntil, addDaysToDate(addMonthsToDate(today, 1), -1));
    assert.equal((await call('ana', 'get_account')).grant.plan, 'pro');
  });

  test('a rejected payment says why, and frees its reference', async () => {
    const payment = await call('ben', 'submit_payment', `'plus', 'BENREF0001'`);
    const decided = await call('owner', 'admin_decide_payment', `$1::uuid, 'reject', ''`, [payment.id]);
    assert.equal(decided.status, 'rejected');
    assert.match(decided.reason, /couldn’t find this payment/);
    const again = await call('ben', 'submit_payment', `'plus', 'BENREF0001'`);
    assert.equal(again.status, 'pending');
    assert.equal(again.amount, 29); // a rejected payment doesn't use up the offer
  });
});

describe('the plan maths match the practice server', () => {
  test('current plan and next month agree for random histories', async () => {
    const owner = users.ben;
    let seed = 7;
    const rand = (n) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let round = 0; round < 60; round++) {
      await db.query('delete from private.plan_periods where account_id = $1', [owner]);
      const periods = [];
      const count = 1 + rand(5);
      for (let i = 0; i < count; i++) {
        const from = addDaysToDate(today, rand(120) - 70);
        const plan = rand(2) ? 'plus' : 'pro';
        const until = addDaysToDate(addMonthsToDate(from, 1), -1);
        periods.push({ plan, from, until });
        await db.query(
          'insert into private.plan_periods (account_id, plan, starts_on, ends_on) values ($1, $2, $3, $4)',
          [owner, plan, from, until]
        );
      }
      for (const offset of [-30, -1, 0, 1, 25]) {
        const day = addDaysToDate(today, offset);
        const sql = (
          await db.query(
            `select private.current_grant($1, $2::date) as g,
                    private.next_period_start($1, 'plus', $2::date)::text as plus,
                    private.next_period_start($1, 'pro', $2::date)::text as pro`,
            [owner, day]
          )
        ).rows[0];
        assert.deepEqual(sql.g, currentGrant(periods, day), `grant on ${day} for ${JSON.stringify(periods)}`);
        assert.equal(sql.plus, nextPeriod(periods, 'plus', day).from);
        assert.equal(sql.pro, nextPeriod(periods, 'pro', day).from);
      }
    }
    await db.query('delete from private.plan_periods where account_id = $1', [owner]);
  });
});

describe('lists', () => {
  const data = { subscriptions: [{ id: 'a', name: 'Netflix' }], homeCurrency: 'PHP', paymentMethods: [] };

  test('saving needs the version this device last saw', async () => {
    const first = await call('ben', 'put_list', `$1::jsonb, 'h1', null`, [JSON.stringify(data)]);
    assert.equal(first.version, 1);
    await failsWith(call('ben', 'put_list', `$1::jsonb, 'h2', null`, [JSON.stringify(data)]), 'PT409', /another device/);
    const second = await call('ben', 'put_list', `$1::jsonb, 'h2', 1`, [JSON.stringify(data)]);
    assert.equal(second.version, 2);
    await failsWith(call('ben', 'put_list', `'{"subscriptions": 3}'::jsonb, 'h3', 2`), 'PT400');
  });

  test('a list is only ever readable by its owner', async () => {
    const mine = await call('ben', 'get_list');
    assert.deepEqual(mine.data, data);
    assert.equal(mine.version, 2);
    assert.equal(await call('owner', 'get_list'), null);
  });

  test('the owner sees when a list was saved, never what is in it', async () => {
    const overview = await call('owner', 'admin_overview');
    const ben = overview.accounts.find((a) => a.email === 'ben@example.com');
    assert.ok(ben.listSavedAt);
    assert.equal(JSON.stringify(overview).includes('Netflix'), false);
  });
});

describe('deleting an account', () => {
  test('removes the sign-in and the list, and keeps payments without the email', async () => {
    await call('ana', 'put_list', `$1::jsonb, 'h', null`, [JSON.stringify({ subscriptions: [] })]);
    await call('ana', 'delete_my_account');
    const left = await db.query(
      `select (select count(*) from auth.users where id = $1)::int as users,
              (select count(*) from private.lists where account_id = $1)::int as lists,
              (select count(*) from private.plan_periods where account_id = $1)::int as periods,
              (select count(*) from private.payments where email = 'ana@example.com')::int as emails,
              (select count(*) from private.payments where reference = 'PRO0000001' and account_id is null)::int as kept`,
      [users.ana]
    );
    assert.deepEqual(left.rows[0], { users: 0, lists: 0, periods: 0, emails: 0, kept: 1 });
    await failsWith(call('ana', 'get_account'), 'PT401');
  });
});
