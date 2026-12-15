import nacl from 'tweetnacl';

/**
 * Subtrak license keys, checked on the device with no server.
 *
 * A key is a tiny record (version, tier, issue day, serial) plus an Ed25519
 * signature over it. Only the seller's computer holds the secret half that
 * signs keys (see scripts/license.mjs); the app ships the public half, so it
 * can tell a real key from a made-up one but can never make one itself.
 *
 * Like any check that runs on the device, a determined person could patch it
 * out of their own copy. Subtrak accepts that: there is no server and no account.
 *
 * Keep this file free of app imports: scripts/license.mjs loads it directly.
 */

export type LicenseTier = 'plus' | 'pro';

export interface LicensePayload {
  tier: LicenseTier;
  /** Eight hex characters, e.g. "1A2B3C4D". Shown to the seller, used to revoke a key. */
  serial: string;
  /** The day the key was made, as YYYY-MM-DD. */
  issuedOn: string;
}

export type LicenseCheck =
  | ({ ok: true } & LicensePayload)
  | { ok: false; reason: 'malformed' | 'invalid' | 'revoked' };

export const LICENSE_PREFIX = 'SUBTRAK-';

const VERSION = 1;
const DOMAIN = 'SUBTRAK-LICENSE-1';
const PAYLOAD_BYTES = 8;
const SIGNATURE_BYTES = 64;
const DAY_ZERO = Date.UTC(2026, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;
const TIER_CODES: Record<LicenseTier, number> = { plus: 1, pro: 2 };
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(bytes: Uint8Array): string {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

function base32Decode(text: string): Uint8Array | null {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text) {
    const value = ALPHABET.indexOf(char);
    if (value < 0) return null;
    buffer = (buffer << 5) | value;
    bits += 5;
    if (bits >= 8) {
      out.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
    buffer &= (1 << bits) - 1;
  }
  return Uint8Array.from(out);
}

function signedMessage(payload: Uint8Array): Uint8Array {
  const domain = Uint8Array.from(DOMAIN, (c) => c.charCodeAt(0));
  const message = new Uint8Array(domain.length + payload.length);
  message.set(domain);
  message.set(payload, domain.length);
  return message;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    buffer = (buffer << 6) | chars.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      out.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
    buffer &= (1 << bits) - 1;
  }
  return Uint8Array.from(out);
}

/** People paste keys with spaces, line breaks, dashes or lower case. */
export function normalizeLicenseKey(input: string): string {
  const upper = input.toUpperCase().replace(/[\s-]+/g, '');
  const body = upper.startsWith('SUBTRAK') ? upper.slice('SUBTRAK'.length) : upper;
  return `${LICENSE_PREFIX}${body}`;
}

/** Makes a signed key. Runs only on the seller's computer (scripts/license.mjs). */
export function makeLicenseKey(
  secretKey: Uint8Array,
  payload: { tier: LicenseTier; serial: Uint8Array; issuedAt: Date }
): string {
  if (payload.serial.length !== 4) throw new Error('serial must be 4 bytes');
  const day = Math.floor((payload.issuedAt.getTime() - DAY_ZERO) / DAY_MS);
  if (day < 0 || day > 0xffff) throw new Error('issue date out of range');
  const bytes = new Uint8Array(PAYLOAD_BYTES);
  bytes[0] = VERSION;
  bytes[1] = TIER_CODES[payload.tier];
  bytes[2] = day >> 8;
  bytes[3] = day & 255;
  bytes.set(payload.serial, 4);
  const signature = nacl.sign.detached(signedMessage(bytes), secretKey);
  const all = new Uint8Array(PAYLOAD_BYTES + SIGNATURE_BYTES);
  all.set(bytes);
  all.set(signature, PAYLOAD_BYTES);
  return `${LICENSE_PREFIX}${base32Encode(all)}`;
}

/**
 * Checks a key against the public key the app ships with. No network.
 * `publicKey` is base64, as `scripts/license.mjs init` prints it.
 */
export function checkLicenseKey(
  rawKey: string,
  publicKey: string,
  revokedSerials: readonly string[] = []
): LicenseCheck {
  const key = normalizeLicenseKey(rawKey);
  const all = base32Decode(key.slice(LICENSE_PREFIX.length));
  if (!all || all.length !== PAYLOAD_BYTES + SIGNATURE_BYTES) return { ok: false, reason: 'malformed' };
  const payload = all.slice(0, PAYLOAD_BYTES);
  const signature = all.slice(PAYLOAD_BYTES);
  const pub = fromBase64(publicKey);
  if (pub.length !== nacl.sign.publicKeyLength) return { ok: false, reason: 'invalid' };
  if (payload[0] !== VERSION) return { ok: false, reason: 'invalid' };
  if (!nacl.sign.detached.verify(signedMessage(payload), signature, pub)) {
    return { ok: false, reason: 'invalid' };
  }
  const tier = (Object.keys(TIER_CODES) as LicenseTier[]).find((t) => TIER_CODES[t] === payload[1]);
  if (!tier) return { ok: false, reason: 'invalid' };
  const serial = toHex(payload.slice(4, 8));
  if (revokedSerials.map((s) => s.toUpperCase()).includes(serial)) {
    return { ok: false, reason: 'revoked' };
  }
  const day = (payload[2] << 8) | payload[3];
  const issuedOn = new Date(DAY_ZERO + day * DAY_MS).toISOString().slice(0, 10);
  return { ok: true, tier, serial, issuedOn };
}
