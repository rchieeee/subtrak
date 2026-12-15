/// <reference types="jest" />
import nacl from 'tweetnacl';
import { checkLicenseKey, makeLicenseKey, normalizeLicenseKey } from '../license';
import { getPriceInWords, isProOnSale } from '../payments';
import type { PaymentConfig } from '../../config/payments';

const pair = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
const PUBLIC = Buffer.from(pair.publicKey).toString('base64');
const SERIAL = Uint8Array.from([0x1a, 0x2b, 0x3c, 0x4d]);
const KEY = makeLicenseKey(pair.secretKey, {
  tier: 'pro',
  serial: SERIAL,
  issuedAt: new Date('2026-12-15T10:00:00Z'),
});

describe('license keys', () => {
  it('accepts a key signed by the seller and reads what it grants', () => {
    expect(KEY.startsWith('SUBTRAK-')).toBe(true);
    expect(checkLicenseKey(KEY, PUBLIC)).toEqual({
      ok: true,
      tier: 'pro',
      serial: '1A2B3C4D',
      issuedOn: '2026-12-15',
    });
  });

  it('survives how people paste: spaces, line breaks, dashes and lower case', () => {
    const messy = `  ${KEY.slice(0, 40).toLowerCase()}\n${KEY.slice(40, 80)} - ${KEY.slice(80)} `;
    expect(normalizeLicenseKey(messy)).toBe(KEY);
    expect(checkLicenseKey(messy, PUBLIC).ok).toBe(true);
  });

  it('rejects a key with one character changed', () => {
    const last = KEY[KEY.length - 2] === 'A' ? 'B' : 'A';
    const tampered = KEY.slice(0, -2) + last + KEY.slice(-1);
    expect(checkLicenseKey(tampered, PUBLIC)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a key signed by anyone else', () => {
    const other = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(9));
    const forged = makeLicenseKey(other.secretKey, {
      tier: 'pro',
      serial: SERIAL,
      issuedAt: new Date('2026-12-15T00:00:00Z'),
    });
    expect(checkLicenseKey(forged, PUBLIC)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('tells a cut-off key apart from a wrong one', () => {
    expect(checkLicenseKey(KEY.slice(0, 60), PUBLIC)).toEqual({ ok: false, reason: 'malformed' });
    expect(checkLicenseKey('hello', PUBLIC)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('stops a revoked key', () => {
    expect(checkLicenseKey(KEY, PUBLIC, ['1a2b3c4d'])).toEqual({ ok: false, reason: 'revoked' });
  });

  it('rejects everything when the app has no public key', () => {
    expect(checkLicenseKey(KEY, '').ok).toBe(false);
  });
});

describe('payment config', () => {
  const CONFIG: PaymentConfig = {
    payeeName: 'AR***E B.',
    priceLabel: '₱249',
    receiptUrl: 'https://m.me/example',
    receiptChannel: 'Messenger',
    licensePublicKey: PUBLIC,
    revokedSerials: [],
  };

  it('is on sale only with a price, a receipt channel and a public key', () => {
    expect(isProOnSale(CONFIG)).toBe(true);
    expect(isProOnSale({ ...CONFIG, priceLabel: '' })).toBe(false);
    expect(isProOnSale({ ...CONFIG, receiptUrl: ' ' })).toBe(false);
    expect(isProOnSale({ ...CONFIG, licensePublicKey: '' })).toBe(false);
  });

  it('names the price only while Pro is on sale', () => {
    expect(getPriceInWords(CONFIG)).toBe('₱249, paid once');
    expect(getPriceInWords({ ...CONFIG, receiptUrl: '' })).toBeNull();
  });
});
