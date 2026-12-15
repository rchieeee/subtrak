/// <reference types="jest" />
import nacl from 'tweetnacl';
import {
  addDaysToDate,
  addMonthsToDate,
  checkLicenseKey,
  makeLicenseKey,
  normalizeLicenseKey,
} from '../license';

const pair = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
const PUBLIC = Buffer.from(pair.publicKey).toString('base64');
const SERIAL = Uint8Array.from([0x1a, 0x2b, 0x3c, 0x4d]);
const KEY = makeLicenseKey(pair.secretKey, {
  tier: 'plus',
  serial: SERIAL,
  issuedOn: '2026-12-15',
  validUntil: '2027-01-14',
});

describe('license keys', () => {
  it('accepts a key signed by the seller and reads its plan and last day', () => {
    expect(KEY.startsWith('SUBTRAK-')).toBe(true);
    expect(checkLicenseKey(KEY, PUBLIC)).toEqual({
      ok: true,
      tier: 'plus',
      serial: '1A2B3C4D',
      issuedOn: '2026-12-15',
      validUntil: '2027-01-14',
    });
  });

  it('survives how people paste: spaces, line breaks, dashes and lower case', () => {
    const messy = `  ${KEY.slice(0, 40).toLowerCase()}\n${KEY.slice(40, 80)} - ${KEY.slice(80)} `;
    expect(normalizeLicenseKey(messy)).toBe(KEY);
    expect(checkLicenseKey(messy, PUBLIC).ok).toBe(true);
  });

  it('rejects a key with one character changed, so the end date cannot be edited', () => {
    for (const at of [12, 20, KEY.length - 2]) {
      const swap = KEY[at] === 'A' ? 'B' : 'A';
      const tampered = KEY.slice(0, at) + swap + KEY.slice(at + 1);
      expect(checkLicenseKey(tampered, PUBLIC).ok).toBe(false);
    }
  });

  it('rejects a key signed by anyone else', () => {
    const other = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(9));
    const forged = makeLicenseKey(other.secretKey, {
      tier: 'pro',
      serial: SERIAL,
      issuedOn: '2026-12-15',
      validUntil: '2036-12-15',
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

  it('refuses to make a key that ends before it starts', () => {
    expect(() =>
      makeLicenseKey(pair.secretKey, {
        tier: 'plus',
        serial: SERIAL,
        issuedOn: '2026-12-15',
        validUntil: '2026-12-14',
      })
    ).toThrow();
  });
});

describe('key dates', () => {
  it('adds months the way a calendar does, clamping at the month end', () => {
    expect(addMonthsToDate('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonthsToDate('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsToDate('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonthsToDate('2026-11-30', 3)).toBe('2027-02-28');
  });

  it('makes one month run from Dec 15 through Jan 14, so renewals never drift', () => {
    const until = addDaysToDate(addMonthsToDate('2026-12-15', 1), -1);
    expect(until).toBe('2027-01-14');
    const renewalStart = addDaysToDate(until, 1);
    expect(addDaysToDate(addMonthsToDate(renewalStart, 1), -1)).toBe('2027-02-14');
  });
});
