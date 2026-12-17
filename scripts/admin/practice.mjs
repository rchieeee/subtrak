/**
 * The practice server: a stand-in for the real accounts backend (Supabase,
 * later), so sign-in, payments and saved lists can be built and tried on this
 * computer before that exists.
 *
 * What is different from the real thing, on purpose:
 * - Sign-in codes are not emailed. The admin page shows them.
 * - Everything is one JSON file next to the signing secret, outside the project.
 * - It only answers this computer (scripts/admin/server.mjs binds 127.0.0.1).
 *
 * What is the same: no passwords, one-time 6-digit codes that expire, session
 * tokens stored only as hashes, one person can only read their own list, and
 * the plan comes from payments the owner approved.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { addDaysToDate, addMonthsToDate } from '../../src/lib/license.ts';
import { getOfferPrice } from '../../src/lib/pricing.ts';
import { DIR, UserError, localToday, readPaymentConfig } from '../lib/keys.mjs';

export const PRACTICE_FILE = path.join(DIR, 'practice-server.json');

const CODE_MINUTES = 10;
const CODE_ATTEMPTS = 5;
const RESEND_SECONDS = 30;
const SESSION_DAYS = 60;
const MAX_LIST_CHARS = 2_000_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A request the person can fix; `status` is the HTTP status to answer with. */
export class PracticeError extends UserError {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const empty = () => ({ accounts: {}, codes: {}, sessions: {}, payments: [], lists: {} });

function load() {
  if (!fs.existsSync(PRACTICE_FILE)) return empty();
  try {
    return { ...empty(), ...JSON.parse(fs.readFileSync(PRACTICE_FILE, 'utf8')) };
  } catch {
    return empty();
  }
}

function save(db) {
  fs.mkdirSync(DIR, { recursive: true });
  const temp = `${PRACTICE_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(temp, PRACTICE_FILE);
}

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const now = () => Date.now();

function cleanEmail(raw) {
  const email = String(raw ?? '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    throw new PracticeError(400, 'Enter an email address like name@example.com.');
  }
  return email;
}

/* ---------- Plans from approved payments ---------- */

/** The last day that periods chained together from `today` cover, or null. */
function coverageEnd(periods, today) {
  let end = null;
  for (const p of periods) if (p.from <= today && today <= p.until && (!end || p.until > end)) end = p.until;
  if (!end) return null;
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of periods) {
      if (p.from <= addDaysToDate(end, 1) && p.until > end) {
        end = p.until;
        grew = true;
      }
    }
  }
  return end;
}

/** The best plan today: Pro over Plus, through the end of its unbroken run. */
export function currentGrant(periods, today) {
  for (const plan of ['pro', 'plus']) {
    const end = coverageEnd(periods.filter((p) => p.plan === plan), today);
    if (end) return { plan, validUntil: end };
  }
  return null;
}

/**
 * When a newly approved month starts. Pro starts today (or after Pro already
 * paid for); Plus starts after everything already paid for, so a Pro month is
 * never cut short by a cheaper one.
 */
export function nextPeriod(periods, plan, today) {
  const ahead = plan === 'pro' ? periods.filter((p) => p.plan === 'pro') : periods;
  const end = coverageEnd(ahead, today);
  const from = end ? addDaysToDate(end, 1) : today;
  return { plan, from, until: addDaysToDate(addMonthsToDate(from, 1), -1) };
}

function lastEnded(periods, today) {
  const past = periods.filter((p) => p.until < today).sort((a, b) => (a.until < b.until ? 1 : -1));
  return past[0] ? { plan: past[0].plan, on: past[0].until } : null;
}

/**
 * What one month costs this account today, with the launch offer on a first
 * purchase; null when the plan isn't on sale. Same as private.quote in
 * supabase/setup.sql: the app shows it, and a payment records it.
 */
async function quoteFor(db, accountId, plan, today) {
  const config = await readPaymentConfig();
  const monthly = Number(config.monthlyPrice[plan]) || 0;
  if (monthly <= 0) return null;
  const paidBefore = db.payments.some((p) => p.accountId === accountId && p.status !== 'rejected');
  const offer = config.launchOffer;
  const offerOn =
    !paidBefore &&
    offer.startsOn &&
    offer.endsOn &&
    today >= offer.startsOn &&
    today <= offer.endsOn &&
    offer.percentOff >= 1 &&
    offer.percentOff <= 90;
  return { monthly, amount: offerOn ? getOfferPrice(monthly, offer.percentOff) : monthly, firstMonth: Boolean(offerOn) };
}

async function priceFor(db, accountId, plan, today) {
  const quote = await quoteFor(db, accountId, plan, today);
  if (!quote) throw new PracticeError(400, 'That plan isn’t on sale right now.');
  return quote;
}

/* ---------- What the app calls ---------- */

export function requestCode(rawEmail) {
  const email = cleanEmail(rawEmail);
  const db = load();
  const existing = db.codes[email];
  if (existing && now() - existing.sentAt < RESEND_SECONDS * 1000) {
    throw new PracticeError(429, 'A code was just sent. Wait a few seconds before asking for another.');
  }
  db.codes[email] = {
    code: String(crypto.randomInt(0, 1_000_000)).padStart(6, '0'),
    sentAt: now(),
    expiresAt: now() + CODE_MINUTES * 60 * 1000,
    attempts: 0,
  };
  save(db);
  return { email, expiresInMinutes: CODE_MINUTES };
}

export function verifyCode(rawEmail, rawCode) {
  const email = cleanEmail(rawEmail);
  const code = String(rawCode ?? '').replace(/\s/g, '');
  const db = load();
  const entry = db.codes[email];
  if (!entry || entry.expiresAt < now()) {
    delete db.codes[email];
    save(db);
    throw new PracticeError(400, 'That code has expired. Ask for a new one.');
  }
  entry.attempts += 1;
  const match =
    code.length === entry.code.length && crypto.timingSafeEqual(Buffer.from(code), Buffer.from(entry.code));
  if (!match) {
    if (entry.attempts >= CODE_ATTEMPTS) {
      delete db.codes[email];
      save(db);
      throw new PracticeError(429, 'Too many wrong codes. Ask for a new one.');
    }
    save(db);
    throw new PracticeError(400, 'That code isn’t right. Check the newest one.');
  }
  delete db.codes[email];
  let account = Object.values(db.accounts).find((a) => a.email === email);
  if (!account) {
    account = { id: crypto.randomUUID(), email, createdAt: new Date().toISOString(), periods: [] };
    db.accounts[account.id] = account;
  }
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[sha256(token)] = {
    accountId: account.id,
    expiresAt: now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  };
  save(db);
  return { token, accountId: account.id, email };
}

/** The account behind a "Bearer <token>" header, or a 401. */
function accountFor(db, authorization) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(String(authorization ?? ''))?.[1];
  const session = token ? db.sessions[sha256(token)] : null;
  if (!session || session.expiresAt < now() || !db.accounts[session.accountId]) {
    throw new PracticeError(401, 'You’re signed out. Sign in again.');
  }
  return db.accounts[session.accountId];
}

export function signOut(authorization) {
  const db = load();
  const token = /^Bearer ([0-9a-f]{64})$/.exec(String(authorization ?? ''))?.[1];
  if (token) delete db.sessions[sha256(token)];
  save(db);
}

function publicPayment(p) {
  return {
    id: p.id,
    plan: p.plan,
    amount: p.amount,
    reference: p.reference,
    status: p.status,
    createdAt: p.createdAt,
    decidedAt: p.decidedAt ?? null,
    reason: p.reason ?? null,
    validUntil: p.validUntil ?? null,
  };
}

export async function getAccount(authorization) {
  const db = load();
  const account = accountFor(db, authorization);
  const today = localToday();
  const list = db.lists[account.id];
  return {
    account: { id: account.id, email: account.email, createdAt: account.createdAt },
    grant: currentGrant(account.periods, today),
    ended: currentGrant(account.periods, today) ? null : lastEnded(account.periods, today),
    paidBefore: db.payments.some((p) => p.accountId === account.id && p.status !== 'rejected'),
    prices: {
      plus: await quoteFor(db, account.id, 'plus', today),
      pro: await quoteFor(db, account.id, 'pro', today),
    },
    payments: db.payments
      .filter((p) => p.accountId === account.id)
      .slice(-10)
      .reverse()
      .map(publicPayment),
    list: list ? { version: list.version, hash: list.hash, updatedAt: list.updatedAt } : null,
  };
}

/** Deletes the sign-in and the saved list. Payments stay, without the email, as tax records. */
export function deleteAccount(authorization) {
  const db = load();
  const account = accountFor(db, authorization);
  delete db.accounts[account.id];
  delete db.lists[account.id];
  delete db.codes[account.email];
  for (const [hash, session] of Object.entries(db.sessions)) {
    if (session.accountId === account.id) delete db.sessions[hash];
  }
  for (const p of db.payments) {
    if (p.accountId === account.id) {
      p.accountId = null;
      p.email = null;
    }
  }
  save(db);
}

export async function submitPayment(authorization, body) {
  const db = load();
  const account = accountFor(db, authorization);
  const plan = body?.plan;
  if (plan !== 'plus' && plan !== 'pro') throw new PracticeError(400, 'Pick Plus or Pro.');
  const reference = String(body?.reference ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (!/^[A-Z0-9]{6,30}$/.test(reference)) {
    throw new PracticeError(400, 'Enter the reference number from your GCash receipt, like 1234 567 890123.');
  }
  if (db.payments.some((p) => p.accountId === account.id && p.status === 'pending')) {
    throw new PracticeError(409, 'You already have a payment waiting to be checked.');
  }
  if (db.payments.some((p) => p.reference === reference && p.status !== 'rejected')) {
    throw new PracticeError(409, 'That reference number was already sent.');
  }
  const today = localToday();
  const { amount, firstMonth } = await priceFor(db, account.id, plan, today);
  const payment = {
    id: crypto.randomUUID(),
    accountId: account.id,
    email: account.email,
    plan,
    amount,
    firstMonth,
    reference,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  db.payments.push(payment);
  save(db);
  return publicPayment(payment);
}

export function getList(authorization) {
  const db = load();
  const account = accountFor(db, authorization);
  return db.lists[account.id] ?? null;
}

export function putList(authorization, body) {
  const db = load();
  const account = accountFor(db, authorization);
  const current = db.lists[account.id];
  const baseVersion = body?.baseVersion ?? null;
  if ((current?.version ?? null) !== baseVersion) {
    throw new PracticeError(409, 'Your list changed on another device.');
  }
  const data = body?.data;
  if (!data || typeof data !== 'object' || !Array.isArray(data.subscriptions)) {
    throw new PracticeError(400, 'That list couldn’t be read.');
  }
  if (JSON.stringify(data).length > MAX_LIST_CHARS) {
    throw new PracticeError(413, 'That list is too big to save.');
  }
  const hash = String(body?.hash ?? '').slice(0, 64);
  const next = { version: (current?.version ?? 0) + 1, hash, updatedAt: new Date().toISOString(), data };
  db.lists[account.id] = next;
  save(db);
  return { version: next.version, hash: next.hash, updatedAt: next.updatedAt };
}

/* ---------- What the admin page calls ---------- */

export function adminOverview() {
  const db = load();
  const today = localToday();
  return {
    file: PRACTICE_FILE,
    payments: [...db.payments].reverse().map((p) => ({ ...publicPayment(p), email: p.email, firstMonth: p.firstMonth })),
    accounts: Object.values(db.accounts)
      .map((a) => ({
        email: a.email,
        createdAt: a.createdAt,
        grant: currentGrant(a.periods, today),
        // When the list was saved, never what is in it.
        listSavedAt: db.lists[a.id]?.updatedAt ?? null,
      }))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    codes: Object.entries(db.codes)
      .filter(([, c]) => c.expiresAt > now())
      .map(([email, c]) => ({ email, code: c.code, expiresAt: new Date(c.expiresAt).toISOString() })),
  };
}

export function decidePayment(id, decision, reason) {
  const db = load();
  const payment = db.payments.find((p) => p.id === id);
  if (!payment) throw new PracticeError(404, 'That payment is gone.');
  if (payment.status !== 'pending') throw new PracticeError(409, 'That payment was already checked.');
  payment.decidedAt = new Date().toISOString();
  if (decision === 'reject') {
    payment.status = 'rejected';
    payment.reason = String(reason || 'We couldn’t find this payment in GCash.').slice(0, 140);
  } else {
    const account = payment.accountId ? db.accounts[payment.accountId] : null;
    if (!account) throw new PracticeError(409, 'That account was deleted. Refund the payment in GCash.');
    const period = nextPeriod(account.periods, payment.plan, localToday());
    account.periods.push(period);
    payment.status = 'approved';
    payment.validUntil = period.until;
  }
  save(db);
  return publicPayment(payment);
}

/** Empties the practice server. Real keys and sales.csv are not touched. */
export function resetPractice() {
  save(empty());
}
