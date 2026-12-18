/**
 * Trak's voice for the admin page: which voice the app uses, read from and
 * written to the one line in src/config/trak.ts, and where his sound files are.
 */
import fs from 'node:fs';
import path from 'node:path';
import { soundFiles, VOICES } from '../sounds/synth.mjs';
import { ROOT, UserError } from './keys.mjs';

export const TRAK_CONFIG_FILE = path.join(ROOT, 'src', 'config', 'trak.ts');
export const SOUNDS_DIR = path.join(ROOT, 'assets', 'sounds');

const LINE = /export const TRAK_VOICE: TrakVoice = '([a-z]+)';/;

export function readTrakVoice(file = TRAK_CONFIG_FILE) {
  const match = LINE.exec(fs.readFileSync(file, 'utf8'));
  if (!match || !VOICES.includes(match[1])) {
    throw new UserError(`Couldn’t find Trak’s voice in ${path.relative(ROOT, file)}.`);
  }
  return match[1];
}

export function setTrakVoice(voice, file = TRAK_CONFIG_FILE) {
  if (!VOICES.includes(voice)) throw new UserError('Pick soft, squeaky or low.');
  const text = fs.readFileSync(file, 'utf8');
  if (!LINE.test(text)) throw new UserError(`Couldn’t find Trak’s voice in ${path.relative(ROOT, file)}.`);
  fs.writeFileSync(file, text.replace(LINE, `export const TRAK_VOICE: TrakVoice = '${voice}';`));
  return { voice };
}

/** The sound files the admin page may play, by the address it asks for. */
export function soundPath(pathname) {
  const match = /^\/sounds\/(trak-[a-z]+(?:-[a-z]+)?\.wav)$/.exec(pathname);
  if (!match) return null;
  const known = soundFiles().some(({ file }) => file === match[1]);
  return known ? path.join(SOUNDS_DIR, match[1]) : null;
}
