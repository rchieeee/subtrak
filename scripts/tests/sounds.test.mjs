/**
 * Trak's sound files: the right format, quiet, clean at both ends, small,
 * and exactly what scripts/sounds/synth.mjs makes today (run `npm run sounds`
 * after changing his voice).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { decodeWav, encodeWav, render, soundFiles } from '../sounds/synth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(ROOT, 'assets', 'sounds');

/** Longest each sound may run, in seconds. */
const MAX_SECONDS = { chirp: 0.3, wake: 0.8, cheer: 1.0, purr: 2.5 };
const PEAK_LIMIT = Math.round(32767 * 10 ** (-3 / 20)); // −3 dBFS

const files = soundFiles();
const read = (file) => decodeWav(fs.readFileSync(path.join(DIR, file)));
const dbfs = (value) => 20 * Math.log10(value / 32768);

describe('Trak’s sound files', () => {
  test('one file for each voice and sound, plus the purr, and nothing else', () => {
    const onDisk = fs.readdirSync(DIR).filter((f) => f.endsWith('.wav')).sort();
    assert.deepEqual(onDisk, files.map((f) => f.file).sort());
  });

  test('the app asks only for files that exist', () => {
    const sources = fs.readFileSync(path.join(ROOT, 'src/lib/trakSoundSources.ts'), 'utf8');
    const asked = [...sources.matchAll(/assets\/sounds\/([\w-]+\.wav)/g)].map((m) => m[1]).sort();
    assert.deepEqual(asked, files.map((f) => f.file).sort());
  });

  for (const { file, sound } of files) {
    test(`${file}: mono 16-bit PCM, short, quiet and clean`, () => {
      const wav = read(file);
      assert.equal(wav.format, 1, 'PCM');
      assert.equal(wav.channels, 1, 'mono');
      assert.equal(wav.bits, 16);
      assert.equal(wav.rate, sound === 'purr' ? 22050 : 32000);

      const seconds = wav.samples.length / wav.rate;
      assert.ok(seconds > 0.1 && seconds <= MAX_SECONDS[sound], `${seconds.toFixed(3)} s`);

      let peak = 0;
      let sum = 0;
      let sumSquares = 0;
      for (const s of wav.samples) {
        peak = Math.max(peak, Math.abs(s));
        sum += s;
        sumSquares += s * s;
      }
      assert.ok(peak <= PEAK_LIMIT, `peak ${dbfs(peak).toFixed(1)} dBFS`);
      const rms = Math.sqrt(sumSquares / wav.samples.length);
      assert.ok(dbfs(rms) < -14 && dbfs(rms) > -30, `rms ${dbfs(rms).toFixed(1)} dBFS`);
      // No offset that would thump when it starts.
      assert.ok(Math.abs(sum / wav.samples.length) < 20, 'DC offset');

      // Starts and ends at silence and eases in and out, so it never clicks.
      const first = wav.samples[0];
      const last = wav.samples[wav.samples.length - 1];
      assert.ok(Math.abs(first) <= 8 && Math.abs(last) <= 8, `ends ${first}, ${last}`);
      const edge = Math.round(wav.rate * 0.0005);
      for (const s of [...wav.samples.slice(0, edge), ...wav.samples.slice(-edge)]) {
        assert.ok(Math.abs(s) <= 64, `edge sample ${s}`);
      }
      assert.ok(fs.statSync(path.join(DIR, file)).size < 100 * 1024, 'under 100 KB');
    });
  }

  test('the purr loops without a seam', () => {
    const { samples } = read('trak-purr.wav');
    // The last sample flows into the first: both sit at silence.
    assert.ok(Math.abs(samples[samples.length - 1] - samples[0]) <= 64);
  });

  test('every file is exactly what synth.mjs makes', () => {
    for (const { file, voice, sound } of files) {
      const made = encodeWav(render(voice, sound));
      const saved = fs.readFileSync(path.join(DIR, file));
      assert.equal(made.length, saved.length, `${file} length`);
      const a = decodeWav(made).samples;
      const b = decodeWav(saved).samples;
      let worst = 0;
      for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
      // Float maths can differ by a hair between machines; anything more
      // means the voice changed without `npm run sounds`.
      assert.ok(worst <= 2, `${file} differs by ${worst}`);
    }
  });

  test('all sounds together stay small', () => {
    const total = files.reduce((sum, { file }) => sum + fs.statSync(path.join(DIR, file)).size, 0);
    assert.ok(total < 500 * 1024, `${(total / 1024).toFixed(0)} KB`);
  });
});
