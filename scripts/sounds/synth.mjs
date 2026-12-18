/**
 * Trak's voice, made from scratch: no recordings, no samples, nothing to
 * license. Each sound is drawn from a few curves (pitch, mouth shape,
 * loudness), so changing his character means changing numbers here.
 *
 * Everything is pure and seeded: the same code always makes the same sound,
 * and `npm run test:scripts` checks the files in assets/sounds still match.
 */

export const VOICES = ['soft', 'squeaky', 'low'];
export const VOICE_SOUNDS = ['chirp', 'wake', 'cheer'];

/** File name for each sound: trak-<voice>-<sound>.wav, plus the shared purr. */
export function soundFiles() {
  const files = [];
  for (const voice of VOICES) {
    for (const sound of VOICE_SOUNDS) files.push({ file: `trak-${voice}-${sound}.wav`, voice, sound });
  }
  files.push({ file: 'trak-purr.wav', voice: null, sound: 'purr' });
  return files;
}

/** How each voice differs: pitch, mouth size (formants) and pace. */
const VOICE_SHAPE = {
  soft: { pitch: 1, mouth: 1, pace: 1 },
  squeaky: { pitch: 1.42, mouth: 1.17, pace: 0.86 },
  low: { pitch: 0.72, mouth: 0.9, pace: 1.12 },
};

const VOICE_RATE = 32000;
const PURR_RATE = 22050;

// ─── Small tools ───────────────────────────────────────────────────────────

/** mulberry32: a tiny seeded random source, so noise is the same every run. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** A value that eases through keyframes [[u 0..1, value], ...]. */
function curve(keys) {
  return (u) => {
    if (u <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [u1, v1] = keys[i];
      if (u <= u1) {
        const [u0, v0] = keys[i - 1];
        return v0 + (v1 - v0) * smooth((u - u0) / (u1 - u0));
      }
    }
    return keys[keys.length - 1][1];
  };
}

/**
 * Mouth shapes as formants [centre Hz, width Hz, gain]: the resonances that
 * make a sound read as "m", "rr", "a" or "ow".
 */
const MOUTH = {
  m: [[290, 120, 1], [1050, 260, 0.16], [2300, 420, 0.04]],
  r: [[640, 150, 1], [1260, 220, 0.6], [2500, 380, 0.2]],
  a: [[900, 170, 1], [1550, 230, 0.68], [2750, 420, 0.22]],
  o: [[560, 140, 1], [950, 200, 0.52], [2500, 420, 0.1]],
};

/** Mouth shape over time from keyframes [[u, 'm'], [u, 'r'], ...]. */
function mouthCurve(keys) {
  return (u) => {
    let i = 1;
    while (i < keys.length - 1 && u > keys[i][0]) i++;
    const [u0, s0] = keys[i - 1];
    const [u1, s1] = keys[i];
    const x = smooth((u - u0) / (u1 - u0 || 1));
    return MOUTH[s0].map(([f, w, g], k) => {
      const [f1, w1, g1] = MOUTH[s1][k];
      return [f + (f1 - f) * x, w + (w1 - w) * x, g + (g1 - g) * x];
    });
  };
}

/**
 * A voiced sound: harmonics of a moving pitch, shaped by a moving mouth.
 * `trill` dips the loudness quickly (the rolled "rr" of a chirp).
 */
function voice({ rate, seconds, pitch, mouth, loudness, trill, vibrato, breath = 0.03, mouthScale = 1, seed = 1 }) {
  const n = Math.round(rate * seconds);
  const out = new Float32Array(n);
  const random = seeded(seed);
  const top = Math.min(7000, rate * 0.42);
  const phases = new Float64Array(96);
  let hiss = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const u = t / seconds;
    let f0 = pitch(u);
    if (vibrato) f0 *= 1 + vibrato.depth * smooth((u - vibrato.from) / 0.15) * Math.sin(2 * Math.PI * vibrato.rate * t);
    const formants = mouth(u);
    const count = Math.min(95, Math.floor(top / f0));
    let s = 0;
    for (let k = 1; k <= count; k++) {
      const hz = k * f0;
      phases[k] += (2 * Math.PI * hz) / rate;
      if (phases[k] > 2 * Math.PI) phases[k] -= 2 * Math.PI;
      let shape = 0;
      for (const [fc, width, gain] of formants) {
        const d = (hz - fc * mouthScale) / ((width * mouthScale) / 2);
        shape += gain / (1 + d * d);
      }
      // A soft source (gentle tilt), fading out before the top so no harmonic pops in.
      s += shape * Math.pow(k, -0.6) * (1 - smooth((hz - top * 0.75) / (top * 0.25))) * Math.sin(phases[k]);
    }
    const w = random() * 2 - 1;
    hiss += 0.22 * (w - hiss);
    s += breath * hiss * 3;
    let a = loudness(u);
    if (trill) {
      const on = smooth((u - trill.from) / 0.08) * (1 - smooth((u - trill.to) / 0.08));
      a *= 1 - trill.depth * on * (0.5 - 0.5 * Math.cos(2 * Math.PI * trill.rate * t));
    }
    out[i] = s * a;
  }
  return out;
}

/** RBJ band-pass filter, run sample by sample. */
function bandpass(rate, hz, q) {
  const w = (2 * Math.PI * hz) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const b2 = -alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

/** RBJ low-pass filter, run sample by sample. */
function lowpass(rate, hz, q) {
  const w = (2 * Math.PI * hz) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b1 = (1 - Math.cos(w)) / a0;
  const b0 = b1 / 2;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

/** Adds a small collar-bell strike: two bright, quickly fading partials. */
function addBell(out, rate, at, hz, strength) {
  const start = Math.round(at * rate);
  const partials = [[1, 1, 0.11], [2.76, 0.32, 0.05], [5.4, 0.08, 0.025]];
  for (let i = start; i < out.length; i++) {
    const t = (i - start) / rate;
    const attack = Math.min(1, t / 0.0015);
    let s = 0;
    for (const [ratio, gain, decay] of partials) {
      if (hz * ratio > rate * 0.42) continue;
      s += gain * Math.exp(-t / decay) * Math.sin(2 * Math.PI * hz * ratio * t);
    }
    out[i] += strength * attack * s;
  }
}

// ─── Trak's sounds ─────────────────────────────────────────────────────────

/** "Mrrp": a tap. A quick rise with a rolled middle. */
function chirp(shape) {
  const p = shape.pitch;
  return voice({
    rate: VOICE_RATE,
    seconds: 0.2 * shape.pace,
    pitch: curve([[0, 560 * p], [0.38, 800 * p], [1, 670 * p]]),
    mouth: mouthCurve([[0, 'm'], [0.22, 'r'], [0.7, 'r'], [1, 'o']]),
    mouthScale: shape.mouth,
    loudness: curve([[0, 0], [0.07, 0.55], [0.22, 1], [0.62, 0.88], [1, 0]]),
    trill: { from: 0.22, to: 0.72, rate: 27 / shape.pace, depth: 0.5 },
    seed: 11,
  });
}

/** "Mrrrow": woken up. Rises, opens wide, then settles like a yawn. */
function wake(shape) {
  const p = shape.pitch;
  return voice({
    rate: VOICE_RATE,
    seconds: 0.6 * shape.pace,
    pitch: curve([[0, 440 * p], [0.25, 560 * p], [0.42, 730 * p], [0.7, 610 * p], [1, 390 * p]]),
    mouth: mouthCurve([[0, 'm'], [0.18, 'r'], [0.42, 'a'], [0.78, 'o'], [1, 'm']]),
    mouthScale: shape.mouth,
    loudness: curve([[0, 0], [0.08, 0.5], [0.42, 1], [0.78, 0.68], [1, 0]]),
    trill: { from: 0.1, to: 0.32, rate: 25 / shape.pace, depth: 0.45 },
    vibrato: { from: 0.42, rate: 5.5, depth: 0.025 },
    breath: 0.07,
    seed: 23,
  });
}

/** A happy trill: three quick rising chirps and his collar bell. */
function cheer(shape) {
  const p = shape.pitch;
  const out = new Float32Array(Math.round(VOICE_RATE * 0.86));
  const notes = [[0, 640], [0.12, 790], [0.24, 960]];
  notes.forEach(([at, base], index) => {
    const note = voice({
      rate: VOICE_RATE,
      seconds: 0.13 * shape.pace,
      pitch: curve([[0, base * 0.92 * p], [0.5, base * 1.08 * p], [1, base * p]]),
      mouth: mouthCurve([[0, 'r'], [1, 'a']]),
      mouthScale: shape.mouth,
      loudness: curve([[0, 0], [0.15, 1], [0.6, 0.8], [1, 0]]),
      trill: { from: 0.1, to: 0.6, rate: 30, depth: 0.3 },
      seed: 31 + index,
    });
    const start = Math.round(at * shape.pace * VOICE_RATE);
    for (let i = 0; i < note.length && start + i < out.length; i++) out[start + i] += note[i] * (0.8 + index * 0.1);
  });
  addBell(out, VOICE_RATE, 0.3, 2100, 0.2);
  addBell(out, VOICE_RATE, 0.37, 2360, 0.13);
  addBell(out, VOICE_RATE, 0.46, 2210, 0.09);
  return out;
}

/**
 * A purr that loops: 25 soft pulses a second, a long breath out and a
 * shorter, quieter breath in. It starts and ends silent, so the loop has no seam.
 */
function purr() {
  const rate = PURR_RATE;
  const seconds = 2;
  const n = rate * seconds;
  const out = new Float32Array(n);
  const random = seeded(7);
  const low = bandpass(rate, 330, 0.9);
  const mid = bandpass(rate, 680, 1.6);
  // Two low-pass stages keep it a rumble, not a hiss.
  const soften = [lowpass(rate, 1100, 0.7), lowpass(rate, 1100, 0.7)];
  for (let i = 0; i < rate; i++) {
    const w = random() * 2 - 1;
    soften[1](soften[0](low(w) + 0.6 * mid(w)));
  }
  const breath = curve([[0, 0], [0.07, 1], [0.5, 0.94], [0.56, 0.32], [0.63, 0.62], [0.93, 0.56], [1, 0]]);
  const pulsesPerSecond = 25;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const phase = (t * pulsesPerSecond) % 1;
    const pulse = phase < 0.62 ? Math.sin((Math.PI * phase) / 0.62) ** 2 : 0;
    const w = random() * 2 - 1;
    const noise = soften[1](soften[0](low(w) + 0.6 * mid(w)));
    const body = 0.5 * Math.sin(2 * Math.PI * 75 * t) + 0.3 * Math.sin(2 * Math.PI * 150 * t + 1);
    out[i] = breath(t / seconds) * (0.18 + 0.82 * pulse) * (noise + 0.35 * pulse * body);
  }
  return { rate, samples: out };
}

// ─── Finishing ─────────────────────────────────────────────────────────────

const dB = (value) => 10 ** (value / 20);

/** Centres the wave, fades the very ends, and sets the level. */
function finish(samples, { rms, peak = -3 }) {
  let mean = 0;
  for (const s of samples) mean += s;
  mean /= samples.length;
  for (let i = 0; i < samples.length; i++) samples[i] -= mean;
  const fadeIn = Math.min(96, samples.length >> 3);
  const fadeOut = Math.min(256, samples.length >> 3);
  for (let i = 0; i < fadeIn; i++) samples[i] *= smooth(i / fadeIn);
  for (let i = 0; i < fadeOut; i++) samples[samples.length - 1 - i] *= smooth(i / fadeOut);
  let sum = 0;
  let top = 0;
  for (const s of samples) {
    sum += s * s;
    top = Math.max(top, Math.abs(s));
  }
  const current = Math.sqrt(sum / samples.length);
  const gain = Math.min(dB(rms) / current, dB(peak) / top);
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

/** Levels: the purr sits under the voice; each voice sound matches the others. */
const LEVEL = { chirp: -17, wake: -18, cheer: -19, purr: -23 };

/** Makes one sound as float samples. */
export function render(voiceName, sound) {
  if (sound === 'purr') {
    const { rate, samples } = purr();
    return { rate, samples: finish(samples, { rms: LEVEL.purr }) };
  }
  const shape = VOICE_SHAPE[voiceName];
  if (!shape) throw new Error(`Unknown voice: ${voiceName}`);
  const make = { chirp, wake, cheer }[sound];
  if (!make) throw new Error(`Unknown sound: ${sound}`);
  return { rate: VOICE_RATE, samples: finish(make(shape), { rms: LEVEL[sound] }) };
}

/** 16-bit mono WAV, with seeded dither so quiet tails stay smooth. */
export function encodeWav({ rate, samples }) {
  const random = seeded(99);
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const dither = (random() - random()) / 32768;
    const v = Math.max(-1, Math.min(1, samples[i] + dither));
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Reads back a file encodeWav wrote: { rate, channels, bits, samples (Int16Array) }. */
export function decodeWav(buffer) {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Not a WAV file');
  }
  const format = buffer.readUInt16LE(20);
  const channels = buffer.readUInt16LE(22);
  const rate = buffer.readUInt32LE(24);
  const bits = buffer.readUInt16LE(34);
  const size = buffer.readUInt32LE(40);
  const samples = new Int16Array(size / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = buffer.readInt16LE(44 + i * 2);
  return { format, channels, rate, bits, samples };
}
