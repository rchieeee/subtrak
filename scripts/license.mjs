#!/usr/bin/env node
/**
 * Makes Subtrak license keys on the seller's computer.
 *
 *   npm run license -- init                 once: create the signing secret
 *   npm run license -- make pro "Juan, ref 1234"   make a key for a buyer
 *   npm run license -- check SUBTRAK-...    check a key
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
import { checkLicenseKey, makeLicenseKey } from '../src/lib/license.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_FILE = path.join(ROOT, 'src', 'config', 'payments.ts');
const DIR = process.env.SUBTRAK_LICENSE_DIR || path.join(os.homedir(), 'Documents', 'subtrak-license');
const SECRET_FILE = path.join(DIR, 'license-secret.json');
const SALES_FILE = path.join(DIR, 'sales.csv');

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
      'sales.csv lists every key you made: date, serial, tier and your note.',
      '',
    ].join('\n')
  );
  writePublicKeyToConfig(record.publicKey);
  console.log(`Created the signing secret: ${SECRET_FILE}`);
  console.log(`Public key written to src/config/payments.ts: ${record.publicKey}`);
  console.log('Back up that folder. Never commit or share license-secret.json.');
} else if (command === 'make') {
  const tier = args[0];
  if (tier !== 'pro' && tier !== 'plus') {
    console.error('Usage: npm run license -- make pro "buyer name, GCash ref"');
    process.exit(1);
  }
  const note = (args.slice(1).join(' ') || '').replace(/[\r\n,]+/g, ' ').trim();
  const { publicKey, secretKey } = loadSecret();
  const serial = new Uint8Array(crypto.randomBytes(4));
  const key = makeLicenseKey(secretKey, { tier, serial, issuedAt: new Date() });
  const check = checkLicenseKey(key, publicKey);
  if (!check.ok) {
    console.error('The new key failed its own check; nothing was saved.');
    process.exit(1);
  }
  if (!fs.existsSync(SALES_FILE)) fs.writeFileSync(SALES_FILE, 'date,serial,tier,note\n');
  fs.appendFileSync(SALES_FILE, `${check.issuedOn},${check.serial},${tier},${note}\n`);
  console.log(`Serial ${check.serial} (${tier}), saved to ${SALES_FILE}`);
  console.log('');
  console.log(key);
} else if (command === 'check') {
  const { publicKey } = loadSecret();
  console.log(checkLicenseKey(args.join(''), publicKey));
} else {
  console.log('Usage: npm run license -- init | make pro "note" | check SUBTRAK-...');
}
