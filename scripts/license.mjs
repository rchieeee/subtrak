#!/usr/bin/env node
/**
 * Makes Subtrak license keys on the seller's computer.
 *
 *   npm run license -- init                          once: create the signing secret
 *   npm run license -- make plus "Juan, ref 1234"    a one-month Plus key from today
 *   npm run license -- make pro "Juan" --months 3    a Pro key for three months
 *   npm run license -- renew SUBTRAK-... "Juan, ref 5678"
 *                                     the next month, starting after the old key ends
 *                                     (--plan pro moves up to Pro, starting today)
 *   npm run license -- check SUBTRAK-...             what a key grants and until when
 *   npm run license -- revoke 1A2B3C4D               turn a key off (refund, leaked)
 *
 * Every key lasts a whole number of months and works through its last day.
 *
 * The signing secret lives OUTSIDE the project (Documents/subtrak-license by
 * default, or SUBTRAK_LICENSE_DIR). Never commit it, never send it to anyone.
 * Back it up: without it you can't make keys that the app accepts.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nacl from 'tweetnacl';
import {
  addDaysToDate,
  addMonthsToDate,
  checkLicenseKey,
  makeLicenseKey,
} from '../src/lib/license.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_FILE = path.join(ROOT, 'src', 'config', 'payments.ts');
const DIR = process.env.SUBTRAK_LICENSE_DIR || path.join(os.homedir(), 'Documents', 'subtrak-license');
const SECRET_FILE = path.join(DIR, 'license-secret.json');
const SALES_FILE = path.join(DIR, 'sales.csv');
const SALES_HEADER = 'date,serial,plan,valid_until,note';
const USAGE = [
  'Usage:',
  '  npm run license -- make plus|pro "buyer, GCash ref" [--months N] [--from YYYY-MM-DD]',
  '  npm run license -- renew SUBTRAK-... "buyer, GCash ref" [--plan plus|pro] [--months N]',
  '  npm run license -- check SUBTRAK-...',
  '  npm run license -- revoke SERIAL',
].join('\n');

/** Today on this computer, as YYYY-MM-DD. */
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Splits "--months 3" style flags from the words of the note. */
function parseArgs(list) {
  const flags = {};
  const words = [];
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].startsWith('--')) {
      flags[list[i].slice(2)] = list[i + 1];
      i += 1;
    } else {
      words.push(list[i]);
    }
  }
  return { flags, words };
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** sales.csv from before monthly keys had no valid_until column: add it once. */
function ensureSalesFile() {
  if (!fs.existsSync(SALES_FILE)) {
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

/** Makes, self-checks and records one key, then prints it. */
function issueKey({ plan, from, months, note }) {
  if (plan !== 'plus' && plan !== 'pro') fail(USAGE);
  if (!Number.isInteger(months) || months < 1 || months > 24) fail('--months must be 1 to 24.');
  const { publicKey, secretKey } = loadSecret();
  const issuedOn = localToday();
  // A month from Dec 15 works through Jan 14, so renewals never drift.
  const validUntil = addDaysToDate(addMonthsToDate(from, months), -1);
  if (validUntil < issuedOn) fail(`That key would already have ended on ${validUntil}. Check --from.`);
  const serial = new Uint8Array(crypto.randomBytes(4));
  const key = makeLicenseKey(secretKey, { tier: plan, serial, issuedOn, validUntil });
  const check = checkLicenseKey(key, publicKey);
  if (!check.ok || check.validUntil !== validUntil) fail('The new key failed its own check; nothing was saved.');
  ensureSalesFile();
  const cleanNote = (note || '').replace(/[\r\n]+/g, ' ').trim();
  const noteCell = /[",]/.test(cleanNote) ? `"${cleanNote.replace(/"/g, '""')}"` : cleanNote;
  fs.appendFileSync(SALES_FILE, `${issuedOn},${check.serial},${plan},${validUntil},${noteCell}\n`);
  console.log(`Serial ${check.serial}: ${plan}, works through ${validUntil}. Saved to ${SALES_FILE}`);
  console.log('');
  console.log(key);
}

const b64 = (bytes) => Buffer.from(bytes).toString('base64');

function loadSecret() {
  if (!fs.existsSync(SECRET_FILE)) {
    console.error(`No signing secret at ${SECRET_FILE}. Run: npm run license -- init`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(SECRET_FILE, 'utf8'));
  return { publicKey: data.publicKey, secretKey: new Uint8Array(Buffer.from(data.secretKey, 'base64')) };
}

function writePublicKeyToConfig(publicKey) {
  const source = fs.readFileSync(CONFIG_FILE, 'utf8');
  const next = source.replace(/licensePublicKey: '[^']*'/, `licensePublicKey: '${publicKey}'`);
  if (next === source && !source.includes(publicKey)) {
    console.error(`Couldn't find licensePublicKey in ${CONFIG_FILE}`);
    process.exit(1);
  }
  fs.writeFileSync(CONFIG_FILE, next);
}

const [command, ...args] = process.argv.slice(2);

if (command === 'init') {
  if (fs.existsSync(SECRET_FILE)) {
    const { publicKey } = loadSecret();
    writePublicKeyToConfig(publicKey);
    console.log(`A signing secret already exists at ${SECRET_FILE}; kept it.`);
    console.log(`Public key in the app: ${publicKey}`);
    process.exit(0);
  }
  fs.mkdirSync(DIR, { recursive: true });
  const pair = nacl.sign.keyPair.fromSeed(new Uint8Array(crypto.randomBytes(32)));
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
  writePublicKeyToConfig(record.publicKey);
  console.log(`Created the signing secret: ${SECRET_FILE}`);
  console.log(`Public key written to src/config/payments.ts: ${record.publicKey}`);
  console.log('Back up that folder. Never commit or share license-secret.json.');
} else if (command === 'make') {
  const { flags, words } = parseArgs(args);
  const from = flags.from || localToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) fail('--from must look like 2027-01-31.');
  issueKey({ plan: words[0], from, months: Number(flags.months || 1), note: words.slice(1).join(' ') });
} else if (command === 'renew') {
  const { flags, words } = parseArgs(args);
  const { publicKey } = loadSecret();
  const old = checkLicenseKey(words[0] || '', publicKey);
  if (!old.ok) fail(`That old key didn't check out (${old.reason}). Use make instead.`);
  // Renewing (or moving down to Plus) starts the day after the old key ends,
  // or today if it already has. Moving up to Pro starts today: the buyer paid
  // for Pro now, not next month.
  const plan = flags.plan || old.tier;
  const dayAfter = addDaysToDate(old.validUntil, 1);
  const today = localToday();
  const upgrading = old.tier === 'plus' && plan === 'pro';
  const from = !upgrading && dayAfter > today ? dayAfter : today;
  issueKey({
    plan,
    from,
    months: Number(flags.months || 1),
    note: words.slice(1).join(' '),
  });
} else if (command === 'check') {
  const { publicKey } = loadSecret();
  const result = checkLicenseKey(args.join(''), publicKey);
  if (!result.ok) console.log(`Not a working key: ${result.reason}`);
  else {
    const state = result.validUntil < localToday() ? 'ended' : 'works through';
    console.log(`Serial ${result.serial}: ${result.tier}, made ${result.issuedOn}, ${state} ${result.validUntil}`);
  }
} else if (command === 'revoke') {
  const serial = (args[0] || '').toUpperCase();
  if (!/^[0-9A-F]{8}$/.test(serial)) fail('Usage: npm run license -- revoke 1A2B3C4D');
  const source = fs.readFileSync(CONFIG_FILE, 'utf8');
  const match = /revokedSerials: \[([^\]]*)\]/.exec(source);
  if (!match) fail(`Couldn't find revokedSerials in ${CONFIG_FILE}`);
  const list = match[1].split(',').map((v) => v.trim().replace(/'/g, '')).filter(Boolean);
  if (list.includes(serial)) {
    console.log(`${serial} is already revoked.`);
  } else {
    list.push(serial);
    const next = source.replace(match[0], `revokedSerials: [${list.map((v) => `'${v}'`).join(', ')}]`);
    fs.writeFileSync(CONFIG_FILE, next);
    console.log(`Revoked ${serial}. Ship the app (deploy) for it to take effect.`);
  }
} else {
  console.log(`npm run license -- init\n${USAGE}`);
}
