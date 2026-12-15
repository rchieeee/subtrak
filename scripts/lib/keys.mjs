/**
 * License keys and payment settings on the seller's computer. Used by
 * `npm run license` (scripts/license.mjs) and the admin page (scripts/admin).
 *
 * The signing secret lives OUTSIDE the project (Documents/subtrak-license by
 * default, or SUBTRAK_LICENSE_DIR). It is read here and never sent anywhere:
 * no function returns it, and the admin page only ever sees finished keys.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import nacl from 'tweetnacl';
import {
  addDaysToDate,
  addMonthsToDate,
  checkLicenseKey,
  makeLicenseKey,
} from '../../src/lib/license.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONFIG_FILE = path.join(ROOT, 'src', 'config', 'payments.ts');
export const DIR =
  process.env.SUBTRAK_LICENSE_DIR || path.join(os.homedir(), 'Documents', 'subtrak-license');
export const SECRET_FILE = path.join(DIR, 'license-secret.json');
export const SALES_FILE = path.join(DIR, 'sales.csv');
const SALES_HEADER = 'date,serial,plan,valid_until,note';

/** A mistake the person can fix; its message is shown as is. */
export class UserError extends Error {}

/** Today on this computer, as YYYY-MM-DD. */
export function localToday(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function hasSecret() {
  return fs.existsSync(SECRET_FILE);
}

function loadSecret() {
  if (!hasSecret()) {
    throw new UserError(`No signing secret at ${SECRET_FILE}. Run: npm run license -- init`);
  }
  const data = JSON.parse(fs.readFileSync(SECRET_FILE, 'utf8'));
  return { publicKey: data.publicKey, secretKey: new Uint8Array(Buffer.from(data.secretKey, 'base64')) };
}

export function getPublicKey() {
  return loadSecret().publicKey;
}

/** Creates the signing secret once and writes its public half into the app. */
export async function initSecret() {
  if (hasSecret()) {
    const publicKey = getPublicKey();
    await updatePaymentConfig({ licensePublicKey: publicKey });
    return { created: false, publicKey };
  }
  fs.mkdirSync(DIR, { recursive: true });
  const pair = nacl.sign.keyPair.fromSeed(new Uint8Array(crypto.randomBytes(32)));
  const b64 = (bytes) => Buffer.from(bytes).toString('base64');
  const record = {
    note: 'Subtrak license signing secret. Keep private. Back up this file.',
    createdAt: new Date().toISOString(),
    publicKey: b64(pair.publicKey),
    secretKey: b64(pair.secretKey),
  };
  fs.writeFileSync(SECRET_FILE, JSON.stringify(record, null, 2), { mode: 0o600 });
  fs.writeFileSync(
    path.join(DIR, 'README.txt'),
    [
      'Subtrak license keys',
      '',
      'license-secret.json signs every license key. Keep it private and back it up',
      '(for example to a USB drive). If you lose it, keys you make later will not',
      'match the app until you ship a new public key, and old keys stop working.',
      'If someone else gets it, they can make keys: make a new one and update the app.',
      '',
      'sales.csv lists every key you made: date, serial, plan, last day and your note.',
      '',
    ].join('\n')
  );
  await updatePaymentConfig({ licensePublicKey: record.publicKey });
  return { created: true, publicKey: record.publicKey };
}

/* ---------- Sales list ---------- */

/** sales.csv from before monthly keys had no valid_until column: add it once. */
function ensureSalesFile() {
  if (!fs.existsSync(SALES_FILE)) {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(SALES_FILE, `${SALES_HEADER}\n`);
    return;
  }
  const lines = fs.readFileSync(SALES_FILE, 'utf8').split(/\r?\n/);
  if (lines[0] === 'date,serial,tier,note') {
    const rows = lines.slice(1).map((line) => {
      if (!line) return line;
      const parts = line.split(',');
      return [...parts.slice(0, 3), '', ...parts.slice(3)].join(',');
    });
    fs.writeFileSync(SALES_FILE, [SALES_HEADER, ...rows].join('\n'));
  }
}

function csvNote(note) {
  const clean = (note || '').replace(/[\r\n]+/g, ' ').trim();
  return /[",]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
}

/** Every key made so far, newest first. */
export function readSales() {
  if (!fs.existsSync(SALES_FILE)) return [];
  ensureSalesFile();
  const rows = [];
  for (const line of fs.readFileSync(SALES_FILE, 'utf8').split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const parts = line.split(',');
    let note = parts.slice(4).join(',');
    if (note.startsWith('"') && note.endsWith('"')) note = note.slice(1, -1).replace(/""/g, '"');
    rows.push({
      date: parts[0],
      serial: parts[1],
      plan: parts[2],
      validUntil: parts[3] || '',
      note,
    });
  }
  return rows.reverse();
}

/* ---------- Making keys ---------- */

function assertPlan(plan) {
  if (plan !== 'plus' && plan !== 'pro') throw new UserError('Pick Plus or Pro.');
}

function assertMonths(months) {
  if (!Number.isInteger(months) || months < 1 || months > 24) {
    throw new UserError('Months must be a whole number from 1 to 24.');
  }
}

/** Makes, self-checks and records one key. Returns the key and what it grants. */
export function issueKey({ plan, from, months = 1, note = '' }) {
  assertPlan(plan);
  assertMonths(months);
  const start = from || localToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new UserError('The start date must look like 2027-01-31.');
  const { publicKey, secretKey } = loadSecret();
  const issuedOn = localToday();
  // A month from Dec 15 works through Jan 14, so renewals never drift.
  const validUntil = addDaysToDate(addMonthsToDate(start, months), -1);
  if (validUntil < issuedOn) {
    throw new UserError(`That key would already have ended on ${validUntil}. Check the start date.`);
  }
  const serial = new Uint8Array(crypto.randomBytes(4));
  const key = makeLicenseKey(secretKey, { tier: plan, serial, issuedOn, validUntil });
  const check = checkLicenseKey(key, publicKey);
  if (!check.ok || check.validUntil !== validUntil) {
    throw new UserError('The new key failed its own check; nothing was saved.');
  }
  ensureSalesFile();
  fs.appendFileSync(SALES_FILE, `${issuedOn},${check.serial},${plan},${validUntil},${csvNote(note)}\n`);
  return { key, serial: check.serial, plan, issuedOn, validUntil };
}

/**
 * The next key for someone who already has one. Renewing (or moving down to
 * Plus) starts the day after the old key ends, or today if it already has.
 * Moving up to Pro starts today: the buyer paid for Pro now, not next month.
 */
export function renewKey({ oldKey, plan, months = 1, note = '' }) {
  const old = findOldKey(oldKey);
  if (!old.ok) {
    throw new UserError(
      old.reason === 'unknown'
        ? 'No key with that serial is in your sales list. Paste the whole key instead.'
        : `That old key didn't check out (${old.reason}). Make a new key instead.`
    );
  }
  const nextPlan = plan || old.tier;
  const dayAfter = addDaysToDate(old.validUntil, 1);
  const today = localToday();
  const upgrading = old.tier === 'plus' && nextPlan === 'pro';
  const from = !upgrading && dayAfter > today ? dayAfter : today;
  return issueKey({ plan: nextPlan, from, months, note });
}

/**
 * An earlier key, by the whole key or by its 8-character serial (looked up in
 * the sales list, so renewal messages only need the serial).
 */
function findOldKey(input) {
  const raw = String(input || '').trim();
  if (/^[0-9A-Fa-f]{8}$/.test(raw)) {
    const serial = raw.toUpperCase();
    const sale = readSales().find((s) => s.serial === serial);
    if (!sale || !sale.validUntil || (sale.plan !== 'plus' && sale.plan !== 'pro')) {
      return { ok: false, reason: 'unknown' };
    }
    return { ok: true, tier: sale.plan, serial, issuedOn: sale.date, validUntil: sale.validUntil };
  }
  return checkLicenseKey(raw, getPublicKey());
}

/** What a key (or a serial from the sales list) grants, and whether it still works today. */
export async function describeKey(rawKey) {
  const config = await readPaymentConfig();
  const result = findOldKey(rawKey);
  if (result.ok && config.revokedSerials.includes(result.serial)) return { ok: false, reason: 'revoked' };
  if (!result.ok) return result;
  return { ...result, state: result.validUntil < localToday() ? 'ended' : 'works' };
}

/** Turns a key off in the app's next deploy. */
export async function revokeSerial(rawSerial) {
  const serial = String(rawSerial || '').toUpperCase();
  if (!/^[0-9A-F]{8}$/.test(serial)) throw new UserError('A serial is 8 characters, like 1A2B3C4D.');
  const config = await readPaymentConfig();
  if (config.revokedSerials.includes(serial)) return { serial, already: true };
  await updatePaymentConfig({ revokedSerials: [...config.revokedSerials, serial] });
  return { serial, already: false };
}

/* ---------- The app's payment settings (src/config/payments.ts) ---------- */

/** The settings as the app sees them right now (re-read every time). */
export async function readPaymentConfig() {
  const url = `${pathToFileURL(CONFIG_FILE).href}?read=${Date.now()}`;
  const mod = await import(url);
  return JSON.parse(JSON.stringify(mod.PAYMENT_CONFIG));
}

const tsString = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** The PAYMENT_CONFIG block for a full settings object. */
export function renderPaymentConfig(c) {
  return [
    'export const PAYMENT_CONFIG: PaymentConfig = {',
    `  payeeName: ${tsString(c.payeeName)},`,
    `  monthlyPrice: { plus: ${Number(c.monthlyPrice.plus)}, pro: ${Number(c.monthlyPrice.pro)} },`,
    '  launchOffer: {',
    `    percentOff: ${Number(c.launchOffer.percentOff)},`,
    `    startsOn: ${tsString(c.launchOffer.startsOn)},`,
    `    endsOn: ${tsString(c.launchOffer.endsOn)},`,
    `    permitNumber: ${tsString(c.launchOffer.permitNumber)},`,
    '  },',
    `  receiptUrl: ${tsString(c.receiptUrl)},`,
    `  receiptChannel: ${tsString(c.receiptChannel)},`,
    `  licensePublicKey: ${tsString(c.licensePublicKey)},`,
    `  revokedSerials: [${c.revokedSerials.map(tsString).join(', ')}],`,
    '};',
  ].join('\n');
}

/** Merges changes into the settings and rewrites only the PAYMENT_CONFIG block. */
export async function updatePaymentConfig(changes) {
  const current = await readPaymentConfig();
  const next = {
    ...current,
    ...changes,
    monthlyPrice: { ...current.monthlyPrice, ...(changes.monthlyPrice || {}) },
    launchOffer: { ...current.launchOffer, ...(changes.launchOffer || {}) },
  };
  const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
  const crlf = raw.includes('\r\n');
  const source = raw.replace(/\r\n/g, '\n');
  const start = source.indexOf('export const PAYMENT_CONFIG: PaymentConfig = {');
  const end = source.indexOf('\n};', start);
  if (start < 0 || end < 0) throw new UserError(`Couldn't find PAYMENT_CONFIG in ${CONFIG_FILE}`);
  const updated = source.slice(0, start) + renderPaymentConfig(next) + source.slice(end + 3);
  fs.writeFileSync(CONFIG_FILE, crlf ? updated.replace(/\n/g, '\r\n') : updated);
  return next;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (value) =>
  DATE_RE.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

/**
 * Checks settings typed into the admin page. Returns the clean values, or
 * errors keyed by field. Nothing is saved unless every field passes.
 */
export function validateSettings(input) {
  const errors = {};
  const text = (value, max) => String(value ?? '').trim().slice(0, max + 1);
  const payeeName = text(input.payeeName, 40);
  if (payeeName.length > 40) errors.payeeName = 'Keep it under 40 characters.';
  const price = (value, field) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0 || n > 100000) {
      errors[field] = 'Whole pesos from 0 to 100,000. 0 keeps the plan off sale.';
    }
    return n;
  };
  const plus = price(input.plusPrice, 'plusPrice');
  const pro = price(input.proPrice, 'proPrice');
  const percentOff = Number(input.percentOff);
  if (!Number.isInteger(percentOff) || percentOff < 1 || percentOff > 90) {
    errors.percentOff = 'A whole number from 1 to 90.';
  }
  const startsOn = text(input.startsOn, 10);
  const endsOn = text(input.endsOn, 10);
  if (startsOn && !isRealDate(startsOn)) errors.startsOn = 'Pick a real date.';
  if (endsOn && !isRealDate(endsOn)) errors.endsOn = 'Pick a real date.';
  if (Boolean(startsOn) !== Boolean(endsOn)) {
    errors[startsOn ? 'endsOn' : 'startsOn'] = 'Set both dates, or neither to turn the offer off.';
  } else if (startsOn && endsOn && endsOn < startsOn) {
    errors.endsOn = 'The offer can’t end before it starts.';
  }
  const permitNumber = text(input.permitNumber, 60);
  if (permitNumber.length > 60 || /[^A-Za-z0-9 .,/#()-]/.test(permitNumber)) {
    errors.permitNumber = 'Letters, numbers and . , / # ( ) - only, under 60 characters.';
  }
  const receiptUrl = text(input.receiptUrl, 300);
  if (receiptUrl) {
    let ok = false;
    try {
      const url = new URL(receiptUrl);
      ok = url.protocol === 'https:' || url.protocol === 'mailto:';
    } catch {
      ok = false;
    }
    if (!ok || receiptUrl.length > 300) {
      errors.receiptUrl = 'Use a full link that starts with https:// (or mailto: for email).';
    }
  }
  const receiptChannel = text(input.receiptChannel, 24);
  if (receiptChannel.length > 24) errors.receiptChannel = 'Keep it short, like Messenger.';
  if (receiptUrl && !receiptChannel) errors.receiptChannel = 'Name the app buyers will use, like Messenger.';
  if (Object.keys(errors).length > 0) return { errors };
  return {
    values: {
      payeeName,
      monthlyPrice: { plus, pro },
      launchOffer: { percentOff, startsOn, endsOn, permitNumber },
      receiptUrl,
      receiptChannel,
    },
  };
}
