// Writes Trak's sounds to assets/sounds: `npm run sounds`.
// Change his voice in scripts/sounds/synth.mjs, run this, then listen on the
// admin page (npm run admin → Trak's sounds) before you commit.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeWav, render, soundFiles } from './synth.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'assets', 'sounds');
fs.mkdirSync(dir, { recursive: true });

for (const { file, voice, sound } of soundFiles()) {
  const wav = encodeWav(render(voice, sound));
  fs.writeFileSync(path.join(dir, file), wav);
  console.log(`${file}  ${(wav.length / 1024).toFixed(1)} KB`);
}
