/**
 * Trak's sounds on iPhone and Android, through expo-audio. Same promises as
 * the web version (trakSound.ts): only right after a touch, quiet, mixed with
 * whatever else is playing, silent when the phone is on silent, and nothing
 * at all when sounds are off.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useTrakStore } from '../store/useTrakStore';
import { TRAK_VOLUME, trakSoundSource, type TrakSoundName } from './trakSoundSources';

type OneShot = 'chirp' | 'wake' | 'cheer';

let mode: Promise<void> | null = null;
const pools = new Map<TrakSoundName, { players: AudioPlayer[]; next: number }>();
let purrRamp: ReturnType<typeof setInterval> | null = null;
let purring = false;
let listening = false;

const soundsOn = () => useTrakStore.getState().soundsOn;

function ensureMode(): Promise<void> {
  // expo-audio plays through the silent switch by default; Trak shouldn't.
  mode ??= setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  if (!listening) {
    listening = true;
    useTrakStore.subscribe((state) => {
      if (!state.soundsOn) stopPurr();
    });
  }
  return mode;
}

/** Quick taps overlap, so the chirp gets a few players to take turns. */
function player(name: TrakSoundName): AudioPlayer {
  let pool = pools.get(name);
  if (!pool) {
    const size = name === 'chirp' ? 3 : 1;
    pool = { players: [], next: 0 };
    for (let i = 0; i < size; i++) {
      const p = createAudioPlayer(trakSoundSource(name));
      p.volume = TRAK_VOLUME;
      pool.players.push(p);
    }
    pools.set(name, pool);
  }
  const chosen = pool.players[pool.next];
  pool.next = (pool.next + 1) % pool.players.length;
  return chosen;
}

/** Phones have no hover; the players are made on the first touch instead. */
export function preloadTrakSounds(): void {}

export function warmUpTrakSounds(): void {
  if (!soundsOn()) return;
  void ensureMode();
  for (const name of ['chirp', 'wake', 'cheer', 'purr'] as const) player(name);
}

export function playTrakSound(name: OneShot, options: { pitch?: number } = {}): void {
  if (!soundsOn()) return;
  void ensureMode();
  try {
    const p = player(name);
    p.shouldCorrectPitch = false;
    p.setPlaybackRate(options.pitch ?? 1);
    void p.seekTo(0);
    p.play();
  } catch {
    // A sound is a nicety; never let it break a tap.
  }
}

function ramp(p: AudioPlayer, to: number, ms: number, done?: () => void) {
  if (purrRamp) clearInterval(purrRamp);
  const steps = 6;
  const from = p.volume;
  let step = 0;
  purrRamp = setInterval(() => {
    step++;
    p.volume = from + ((to - from) * step) / steps;
    if (step >= steps) {
      if (purrRamp) clearInterval(purrRamp);
      purrRamp = null;
      done?.();
    }
  }, ms / steps);
}

export function startPurr(): void {
  if (!soundsOn() || purring) return;
  void ensureMode();
  try {
    const p = player('purr');
    purring = true;
    p.loop = true;
    p.volume = 0;
    void p.seekTo(0);
    p.play();
    ramp(p, TRAK_VOLUME, 300);
  } catch {
    purring = false;
  }
}

export function stopPurr(): void {
  if (!purring) return;
  purring = false;
  const p = pools.get('purr')?.players[0];
  if (!p) return;
  ramp(p, 0, 200, () => {
    try {
      p.pause();
    } catch {
      // Already gone.
    }
  });
}
