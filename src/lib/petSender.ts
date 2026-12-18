/**
 * Sends landing-page pets to the shared count: in small batches, only after
 * someone pets Trak on this visit, with a few spaced-out retries, and not
 * again this visit once the count says it isn't set up.
 *
 * Everything it touches comes in through `deps`, so tests can drive it.
 */
import {
  FIRST_SEND_MS,
  SEND_EVERY_MS,
  allowPet,
  batchSize,
  reachedMilestone,
  retryDelay,
} from './trakPets';

/** Thrown by `send`. `permanent`: retrying won't help this visit. */
export class PetsUnavailable extends Error {
  readonly permanent: boolean;

  constructor(permanent: boolean) {
    super(permanent ? 'The shared pet count isn’t set up.' : 'Couldn’t reach the shared pet count.');
    this.permanent = permanent;
  }
}

export interface PetResult {
  counted: boolean;
  /** The milestone this pet reached (10, 50, 100…), if any. */
  milestone: number | null;
}

export interface PetSenderDeps {
  /** False when there is nowhere to send pets: only "from you" shows. */
  enabled: boolean;
  /** Adds `count` pets and returns everyone's total. */
  send: (count: number, keepalive: boolean) => Promise<number>;
  myPets: () => number;
  unsentPets: () => number;
  addPet: () => void;
  markSent: (count: number) => void;
  /** Everyone's total, or null to hide it. */
  setTotal: (total: number | null) => void;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export function createPetSender(deps: PetSenderDeps) {
  const now = deps.now ?? Date.now;
  const setTimer = deps.setTimer ?? ((run, ms) => setTimeout(run, ms));
  const clearTimer = deps.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));

  let recent: number[] = [];
  let timer: unknown = null;
  let inFlight = false;
  let failures = 0;
  let stopped = !deps.enabled;
  let pettedThisVisit = false;
  let sentOnce = false;

  const stop = () => {
    stopped = true;
    deps.setTotal(null);
  };

  const schedule = (ms: number) => {
    if (stopped || timer !== null) return;
    timer = setTimer(() => {
      timer = null;
      void flush();
    }, ms);
  };

  async function flush(keepalive = false): Promise<void> {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    if (stopped || inFlight || !pettedThisVisit) return;
    const count = batchSize(deps.unsentPets());
    if (count === 0) return;
    inFlight = true;
    try {
      const total = await deps.send(count, keepalive);
      deps.markSent(count);
      failures = 0;
      sentOnce = true;
      deps.setTotal(total);
      if (deps.unsentPets() > 0) schedule(SEND_EVERY_MS);
    } catch (error) {
      if (error instanceof PetsUnavailable && error.permanent) {
        stop();
      } else {
        failures++;
        const wait = retryDelay(failures);
        if (wait === null) stop();
        else schedule(wait);
      }
    } finally {
      inFlight = false;
    }
  }

  return {
    pet(): PetResult {
      const check = allowPet(recent, now());
      recent = check.recent;
      if (!check.allowed) return { counted: false, milestone: null };
      const before = deps.myPets();
      deps.addPet();
      pettedThisVisit = true;
      schedule(sentOnce ? SEND_EVERY_MS : FIRST_SEND_MS);
      return { counted: true, milestone: reachedMilestone(before, before + 1) };
    },
    /** Sends what's left now; `keepalive` lets it finish as the page closes. */
    flush,
    dispose() {
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
  };
}
