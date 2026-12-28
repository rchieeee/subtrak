/**
 * Trak's sounds on the web, through the Web Audio API: it starts quickly
 * enough for a tap, can change pitch per chirp, and on iPhone it mixes with
 * music and follows the silent switch.
 *
 * Phones use trakSound.native.ts (expo-audio). Both only ever play right
 * after someone touches Trak, and nothing plays when sounds are off.
 */
import { Asset } from 'expo-asset';
import { useTrakStore } from '../store/useTrakStore';
import { LATE_MS, TRAK_VOLUME, trakSoundSource, type TrakSoundName } from './trakSoundSources';

type OneShot = 'chirp' | 'wake' | 'cheer';

let context: AudioContext | null = null;
let master: GainNode | null = null;
const bytes = new Map<TrakSoundName, Promise<ArrayBuffer | null>>();
const buffers = new Map<TrakSoundName, Promise<AudioBuffer | null>>();
let purr: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let purrWanted = false;

const soundsOn = () => useTrakStore.getState().soundsOn;

function getContext(): AudioContext | null {
  if (context) return context;
  if (typeof window === 'undefined') return null;
  const Context =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  try {
    // Ask the browser to treat these as background sounds: they mix with
    // music, and Safari on iPhone keeps them quiet when the phone is on silent.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
    context = new Context();
  } catch {
    return null;
  }
  master = context.createGain();
  master.gain.value = TRAK_VOLUME;
  master.connect(context.destination);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPurr();
  });
  useTrakStore.subscribe((state) => {
    if (!state.soundsOn) stopPurr();
  });
  return context;
}

/**
 * The file's bytes. Fetching needs no audio engine, so this can run before
 * the tap that is allowed to start one (a hover, a finger landing).
 */
function fetchBytes(name: TrakSoundName): Promise<ArrayBuffer | null> {
  const cached = bytes.get(name);
  if (cached) return cached;
  const pending = (async () => {
    try {
      const uri = Asset.fromModule(trakSoundSource(name)).uri;
      const response = await fetch(uri);
      return response.ok ? await response.arrayBuffer() : null;
    } catch {
      return null;
    }
  })();
  bytes.set(name, pending);
  void pending.then((result) => {
    if (result === null && bytes.get(name) === pending) bytes.delete(name);
  });
  return pending;
}

function load(name: TrakSoundName, audio: AudioContext): Promise<AudioBuffer | null> {
  const cached = buffers.get(name);
  if (cached) return cached;
  const pending = fetchBytes(name).then(async (data) => {
    if (!data) return null;
    try {
      // decodeAudioData takes ownership of the bytes, so it gets a copy.
      const copy = data.slice(0);
      return await new Promise<AudioBuffer>((resolve, reject) => audio.decodeAudioData(copy, resolve, reject));
    } catch {
      return null;
    }
  });
  buffers.set(name, pending);
  void pending.then((result) => {
    if (result === null && buffers.get(name) === pending) buffers.delete(name);
  });
  return pending;
}

/** Starts the audio if it is paused. Call it during the touch itself. */
function wake(audio: AudioContext): Promise<void> {
  return audio.state === 'running' ? Promise.resolve() : audio.resume().catch(() => {});
}

/** Downloads the sounds when a pointer reaches Trak. Starts no audio. */
export function preloadTrakSounds(): void {
  if (!soundsOn() || typeof window === 'undefined') return;
  for (const name of ['chirp', 'wake', 'cheer', 'purr'] as const) void fetchBytes(name);
}

/**
 * Gets the sounds ready the moment a finger or click lands on Trak: it
 * downloads the files and sets up the audio engine (the slow part, on the
 * first touch) while he crouches, so the hop itself never waits and the
 * first chirp isn't late. Nothing plays here.
 */
export function warmUpTrakSounds(): void {
  if (!soundsOn() || typeof window === 'undefined') return;
  for (const name of ['chirp', 'wake', 'cheer', 'purr'] as const) void fetchBytes(name);
  const audio = getContext();
  if (audio) void load('chirp', audio);
}

/** One short sound. `pitch` 1 is as recorded; 1.1 is a little higher and quicker. */
export function playTrakSound(name: OneShot, options: { pitch?: number } = {}): void {
  if (!soundsOn()) return;
  const audio = getContext();
  if (!audio || !master) return;
  const asked = performance.now();
  const output = master;
  void Promise.all([load(name, audio), wake(audio)]).then(([buffer]) => {
    if (!buffer || !soundsOn() || audio.state !== 'running') return;
    if (performance.now() - asked > LATE_MS[name]) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = options.pitch ?? 1;
    source.connect(output);
    source.start();
  });
}

/** A purr that keeps going until stopPurr(): for holding (petting) Trak. */
export function startPurr(): void {
  purrWanted = true;
  if (!soundsOn()) return;
  const audio = getContext();
  if (!audio || !master) return;
  const output = master;
  void Promise.all([load('purr', audio), wake(audio)]).then(([buffer]) => {
    if (!buffer || !purrWanted || purr || !soundsOn() || audio.state !== 'running') return;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, audio.currentTime);
    gain.gain.linearRampToValueAtTime(1, audio.currentTime + 0.35);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    gain.connect(output);
    source.start();
    purr = { source, gain };
  });
}

export function stopPurr(): void {
  purrWanted = false;
  if (!purr || !context) return;
  const { source, gain } = purr;
  purr = null;
  const now = context.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(0, now + 0.25);
  source.stop(now + 0.3);
}
