// Tests for the seller-side scripts: `npm run test:scripts`.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderPaymentConfig, validateSettings } from '../lib/keys.mjs';
import { currentGrant, nextPeriod } from '../admin/practice.mjs';

const good = {
  payeeName: 'AR***E B.',
  plusPrice: '49',
  proPrice: '99',
  percentOff: '40',
  startsOn: '2027-01-05',
  endsOn: '2027-01-19',
  permitNumber: 'FTEB-12345 Series of 2027',
  receiptUrl: 'https://m.me/subtrak',
  receiptChannel: 'Messenger',
};

describe('admin settings', () => {
  it('accepts sensible settings', () => {
    const { values, errors } = validateSettings(good);
    assert.equal(errors, undefined);
    assert.deepEqual(values.monthlyPrice, { plus: 49, pro: 99 });
    assert.equal(values.launchOffer.endsOn, '2027-01-19');
  });

  it('rejects unsafe or broken values field by field', () => {
    const { errors } = validateSettings({
      ...good,
      plusPrice: '49.5',
      percentOff: '95',
      endsOn: '2027-01-01',
      permitNumber: '<script>',
      receiptUrl: 'javascript:alert(1)',
    });
    assert.deepEqual(Object.keys(errors).sort(), ['endsOn', 'percentOff', 'permitNumber', 'plusPrice', 'receiptUrl']);
  });

  it('needs both offer dates or neither, and a button name with a link', () => {
    assert.ok(validateSettings({ ...good, endsOn: '' }).errors.endsOn);
    assert.ok(validateSettings({ ...good, receiptChannel: '' }).errors.receiptChannel);
    assert.equal(validateSettings({ ...good, startsOn: '', endsOn: '' }).errors, undefined);
    assert.ok(validateSettings({ ...good, startsOn: '2027-02-30' }).errors.startsOn);
  });

  it('writes quotes and backslashes safely into the config file', () => {
    const text = renderPaymentConfig({
      payeeName: "O'Neil \\ B.",
      monthlyPrice: { plus: 49, pro: 99 },
      launchOffer: { percentOff: 40, startsOn: '', endsOn: '', permitNumber: '' },
      receiptUrl: '',
      receiptChannel: '',
      licensePublicKey: 'abc=',
      revokedSerials: ['1A2B3C4D'],
    });
    assert.match(text, /payeeName: 'O\\'Neil \\\\ B\.',/);
    assert.match(text, /revokedSerials: \['1A2B3C4D'\],/);
  });
});

describe('practice server plans', () => {
  it('starts a first month today and runs through the day before the same date next month', () => {
    assert.deepEqual(nextPeriod([], 'plus', '2026-12-15'), { plan: 'plus', from: '2026-12-15', until: '2027-01-14' });
  });

  it('adds a renewal after the current month, never on top of it', () => {
    const periods = [{ plan: 'plus', from: '2026-12-15', until: '2027-01-14' }];
    assert.equal(nextPeriod(periods, 'plus', '2027-01-10').from, '2027-01-15');
    periods.push(nextPeriod(periods, 'plus', '2027-01-10'));
    assert.deepEqual(currentGrant(periods, '2027-01-10'), { plan: 'plus', validUntil: '2027-02-14' });
  });

  it('starts Pro today, and keeps a Plus month for after a Pro month', () => {
    const plus = [{ plan: 'plus', from: '2026-12-15', until: '2027-01-14' }];
    assert.equal(nextPeriod(plus, 'pro', '2026-12-20').from, '2026-12-20');
    const pro = [{ plan: 'pro', from: '2026-12-15', until: '2027-01-14' }];
    assert.equal(nextPeriod(pro, 'plus', '2026-12-20').from, '2027-01-15');
  });

  it('prefers Pro while it lasts, then falls back to Plus', () => {
    const periods = [
      { plan: 'plus', from: '2026-12-01', until: '2027-02-01' },
      { plan: 'pro', from: '2026-12-20', until: '2027-01-19' },
    ];
    assert.deepEqual(currentGrant(periods, '2027-01-05'), { plan: 'pro', validUntil: '2027-01-19' });
    assert.deepEqual(currentGrant(periods, '2027-01-25'), { plan: 'plus', validUntil: '2027-02-01' });
    assert.equal(currentGrant(periods, '2027-02-02'), null);
  });
});

describe('admin server modules', () => {
  // Plain Node needs file extensions on relative imports; Metro doesn't.
  // This fails if a shared src/ file the admin page loads drops one.
  it('loads the Supabase owner sign-in and the shared app code', async () => {
    const owner = await import('../admin/owner.mjs');
    assert.equal(typeof owner.supabaseOverview, 'function');
    assert.equal(typeof owner.ownerVerify, 'function');
  });
});

describe('owner price sync', () => {
  const config = {
    monthlyPrice: { plus: 49, pro: 99 },
    launchOffer: { percentOff: 40, startsOn: '2027-01-05', endsOn: '2027-01-19', permitNumber: '' },
  };
  const settings = { plus_monthly: 49, pro_monthly: 99, offer_percent: 40, offer_starts: '2027-01-05', offer_ends: '2027-01-19' };

  it('sees when Supabase charges what the app lists, and when it doesn’t', async () => {
    const { pricesMatch } = await import('../admin/owner.mjs');
    assert.equal(pricesMatch(settings, config), true);
    assert.equal(pricesMatch({ ...settings, plus_monthly: 0 }, config), false); // a fresh setup
    assert.equal(pricesMatch({ ...settings, offer_ends: null }, config), false);
    assert.equal(pricesMatch(null, config), false);
    const noOffer = { ...config, launchOffer: { percentOff: 40, startsOn: '', endsOn: '', permitNumber: '' } };
    assert.equal(pricesMatch({ ...settings, offer_starts: null, offer_ends: null }, noOffer), true);
  });
});

describe('Trak’s voice on the admin page', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { readTrakVoice, setTrakVoice, soundPath, TRAK_CONFIG_FILE, SOUNDS_DIR } = await import('../lib/trakVoice.mjs');
  const { VOICES } = await import('../sounds/synth.mjs');

  const copyConfig = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'subtrak-voice-'));
    const file = path.join(dir, 'trak.ts');
    fs.copyFileSync(TRAK_CONFIG_FILE, file);
    return file;
  };

  it('the app and the sound maker list the same voices', () => {
    const text = fs.readFileSync(TRAK_CONFIG_FILE, 'utf8');
    const listed = /TRAK_VOICES: readonly TrakVoice\[\] = \[([^\]]*)\]/.exec(text)[1];
    assert.deepEqual(listed.match(/'([a-z]+)'/g).map((v) => v.slice(1, -1)), VOICES);
    assert.ok(VOICES.includes(readTrakVoice()));
  });

  it('changes only the voice line, and only to a real voice', () => {
    const file = copyConfig();
    const before = fs.readFileSync(file, 'utf8');
    setTrakVoice('low', file);
    assert.equal(readTrakVoice(file), 'low');
    const after = fs.readFileSync(file, 'utf8');
    assert.equal(after.replace("= 'low';", "= 'soft';"), before.replace(/= '[a-z]+';/, "= 'soft';"));
    assert.throws(() => setTrakVoice('loud', file), /Pick soft, squeaky or low/);
    assert.throws(() => setTrakVoice("soft'; alert(1); '", file), /Pick/);
    assert.equal(readTrakVoice(file), 'low');
  });

  it('serves only Trak’s own sound files', () => {
    assert.equal(soundPath('/sounds/trak-soft-chirp.wav'), path.join(SOUNDS_DIR, 'trak-soft-chirp.wav'));
    assert.equal(soundPath('/sounds/trak-purr.wav'), path.join(SOUNDS_DIR, 'trak-purr.wav'));
    for (const bad of ['/sounds/../package.json', '/sounds/trak-soft-chirp.wav/', '/sounds/trak-loud-chirp.wav', '/sounds/%2e%2e/x.wav', '/sounds/trak-soft-chirp.mp3']) {
      assert.equal(soundPath(bad), null, bad);
    }
  });

  it('the page may play sounds from itself and nowhere else', () => {
    const server = fs.readFileSync(new URL('../admin/server.mjs', import.meta.url), 'utf8');
    assert.match(server, /media-src 'self';/);
    assert.match(server, /default-src 'none'/);
  });
});
