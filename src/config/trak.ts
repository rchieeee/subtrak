/**
 * Trak's voice: which set of sounds he uses (assets/sounds/trak-<voice>-*.wav).
 * Listen to all three on the admin page (npm run admin → Trak's sounds) and
 * pick one there; it rewrites this line.
 */
export type TrakVoice = 'soft' | 'squeaky' | 'low';

export const TRAK_VOICES: readonly TrakVoice[] = ['soft', 'squeaky', 'low'];

export const TRAK_VOICE: TrakVoice = 'soft';
