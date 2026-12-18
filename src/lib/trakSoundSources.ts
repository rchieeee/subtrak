import { TRAK_VOICE, type TrakVoice } from '../config/trak';

/** The four things Trak can say. Made by scripts/sounds (npm run sounds). */
export type TrakSoundName = 'chirp' | 'wake' | 'cheer' | 'purr';

type VoiceSound = Exclude<TrakSoundName, 'purr'>;

const VOICE_FILES: Record<TrakVoice, Record<VoiceSound, number>> = {
  soft: {
    chirp: require('../../assets/sounds/trak-soft-chirp.wav'),
    wake: require('../../assets/sounds/trak-soft-wake.wav'),
    cheer: require('../../assets/sounds/trak-soft-cheer.wav'),
  },
  squeaky: {
    chirp: require('../../assets/sounds/trak-squeaky-chirp.wav'),
    wake: require('../../assets/sounds/trak-squeaky-wake.wav'),
    cheer: require('../../assets/sounds/trak-squeaky-cheer.wav'),
  },
  low: {
    chirp: require('../../assets/sounds/trak-low-chirp.wav'),
    wake: require('../../assets/sounds/trak-low-wake.wav'),
    cheer: require('../../assets/sounds/trak-low-cheer.wav'),
  },
};

const PURR: number = require('../../assets/sounds/trak-purr.wav');

export function trakSoundSource(name: TrakSoundName, voice: TrakVoice = TRAK_VOICE): number {
  return name === 'purr' ? PURR : VOICE_FILES[voice][name];
}

/** Volume for every sound: quiet, so he's cute rather than loud. */
export const TRAK_VOLUME = 0.6;

/**
 * How late a sound may start after the touch that asked for it. Later than
 * this it would feel disconnected, so it is skipped. The cheer follows an
 * animation, so it can wait longer.
 */
export const LATE_MS: Record<VoiceSound, number> = { chirp: 250, wake: 350, cheer: 700 };
