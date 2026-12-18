/**
 * The pet counter on the landing page: your own count (kept in this browser)
 * and everyone's (one shared number in Supabase, public.pet_trak).
 *
 * Pure rules only; the hook in components/landing/usePetCounter.ts runs them.
 */

/** Your counts that earn a happy trill. */
export const PET_MILESTONES = [10, 50, 100, 500, 1000, 5000, 10000] as const;

/** The milestone crossed going from `before` to `after` pets, if any. */
export function reachedMilestone(before: number, after: number): number | null {
  for (const milestone of PET_MILESTONES) {
    if (before < milestone && after >= milestone) return milestone;
  }
  return null;
}

/** Faster than a person can tap: anything above this is a script or a stuck key. */
export const MAX_PETS_PER_SECOND = 8;

/** True if a pet at `now` counts, given the times of recent pets. */
export function allowPet(recent: readonly number[], now: number): { allowed: boolean; recent: number[] } {
  const kept = recent.filter((at) => now - at < 1000);
  if (kept.length >= MAX_PETS_PER_SECOND) return { allowed: false, recent: kept };
  return { allowed: true, recent: [...kept, now] };
}

/** At most this many pets in one request; Supabase clamps to the same number. */
export const MAX_BATCH = 30;

export function batchSize(unsent: number): number {
  return Math.max(0, Math.min(Math.floor(unsent), MAX_BATCH));
}

/** The first send waits a moment so quick taps go together; later ones wait longer. */
export const FIRST_SEND_MS = 700;
export const SEND_EVERY_MS = 2500;

/** How long to wait after the nth failure in a row, or null to stop trying this visit. */
export function retryDelay(failures: number): number | null {
  return [3000, 10000, 30000][failures - 1] ?? null;
}

export function formatPets(count: number): string {
  return Math.max(0, Math.floor(count)).toLocaleString('en-US');
}

/** "1 pet from you" / "12 pets from you". */
export function petsFromYou(count: number): string {
  return count === 1 ? 'pet from you' : 'pets from you';
}

/** The whole line in words, for screen readers. */
export function petSentence(mine: number, everyone: number | null): string {
  if (mine === 0 && everyone === null) return 'Tap Trak to pet him.';
  const you = `${formatPets(mine)} ${petsFromYou(mine)}`;
  return everyone === null ? `${you}.` : `${you}, ${formatPets(everyone)} from everyone.`;
}
