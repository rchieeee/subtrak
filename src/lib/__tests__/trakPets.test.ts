/// <reference types="jest" />
import {
  MAX_BATCH,
  MAX_PETS_PER_SECOND,
  allowPet,
  batchSize,
  formatPets,
  petSentence,
  petsFromYou,
  reachedMilestone,
  retryDelay,
} from '../trakPets';
import { FRESH_STREAK, STREAK_GAP_MS, nextChirp } from '../trakVoice';

describe('pet milestones', () => {
  it('fires once, on the pet that crosses it', () => {
    expect(reachedMilestone(8, 9)).toBeNull();
    expect(reachedMilestone(9, 10)).toBe(10);
    expect(reachedMilestone(10, 11)).toBeNull();
    expect(reachedMilestone(99, 100)).toBe(100);
  });
});

describe('pet rate', () => {
  it('counts a person tapping fast, not a script', () => {
    let recent: number[] = [];
    let counted = 0;
    for (let i = 0; i < 20; i++) {
      const result = allowPet(recent, 1000 + i * 20); // 50 taps a second
      recent = result.recent;
      if (result.allowed) counted++;
    }
    expect(counted).toBe(MAX_PETS_PER_SECOND);
  });

  it('lets pets count again a second later', () => {
    let recent: number[] = [];
    for (let i = 0; i < MAX_PETS_PER_SECOND; i++) recent = allowPet(recent, i).recent;
    expect(allowPet(recent, 500).allowed).toBe(false);
    expect(allowPet(recent, 1200).allowed).toBe(true);
  });
});

describe('sending pets', () => {
  it('sends at most one batch at a time', () => {
    expect(batchSize(0)).toBe(0);
    expect(batchSize(7)).toBe(7);
    expect(batchSize(500)).toBe(MAX_BATCH);
    expect(batchSize(-3)).toBe(0);
  });

  it('backs off, then stops for the visit', () => {
    expect(retryDelay(1)).toBe(3000);
    expect(retryDelay(3)).toBe(30000);
    expect(retryDelay(4)).toBeNull();
  });
});

describe('pet words', () => {
  it('reads naturally', () => {
    expect(formatPets(18204)).toBe('18,204');
    expect(petsFromYou(1)).toBe('pet from you');
    expect(petsFromYou(2)).toBe('pets from you');
    expect(petSentence(0, null)).toBe('Tap Trak to pet him.');
    expect(petSentence(1, null)).toBe('1 pet from you.');
    expect(petSentence(12, 18204)).toBe('12 pets from you, 18,204 from everyone.');
  });
});

describe('Trak’s chirp', () => {
  const steady = () => 0.5; // no wobble

  it('climbs with quick taps and settles after a pause', () => {
    let streak = FRESH_STREAK;
    const pitches: number[] = [];
    for (let i = 0; i < 10; i++) {
      const next = nextChirp(streak, i * 200, steady);
      pitches.push(next.pitch);
      streak = next.streak;
    }
    expect(pitches[0]).toBeCloseTo(1);
    expect(pitches[3]).toBeGreaterThan(pitches[2]);
    expect(Math.max(...pitches)).toBeCloseTo(1.15);
    const rested = nextChirp(streak, 9 * 200 + STREAK_GAP_MS + 1, steady);
    expect(rested.pitch).toBeCloseTo(1);
  });

  it('wobbles a little, never a lot', () => {
    for (const r of [0, 0.25, 0.75, 0.999]) {
      const { pitch } = nextChirp(FRESH_STREAK, 0, () => r);
      expect(pitch).toBeGreaterThan(0.96);
      expect(pitch).toBeLessThan(1.04);
    }
  });
});
