/// <reference types="jest" />
import { FIRST_SEND_MS, SEND_EVERY_MS } from '../trakPets';
import { createPetSender, PetsUnavailable, type PetSenderDeps } from '../petSender';

/** A sender with a fake clock, fake timers and a fake shared count. */
function setup(options: { enabled?: boolean; send?: PetSenderDeps['send'] } = {}) {
  let clock = 1_000_000;
  let timers: { at: number; run: () => void; id: number }[] = [];
  let nextId = 1;
  const store = { myPets: 0, unsentPets: 0 };
  let shared = 500;
  const sent: { count: number; keepalive: boolean }[] = [];
  const totals: (number | null)[] = [];

  const send =
    options.send ??
    (async (count: number, keepalive: boolean) => {
      sent.push({ count, keepalive });
      shared += count;
      return shared;
    });

  const sender = createPetSender({
    enabled: options.enabled ?? true,
    send: async (count, keepalive) => {
      if (options.send) sent.push({ count, keepalive });
      return send(count, keepalive);
    },
    myPets: () => store.myPets,
    unsentPets: () => store.unsentPets,
    addPet: () => {
      store.myPets++;
      store.unsentPets++;
    },
    markSent: (count) => {
      store.unsentPets = Math.max(0, store.unsentPets - count);
    },
    setTotal: (total) => totals.push(total),
    now: () => clock,
    setTimer: (run, ms) => {
      const id = nextId++;
      timers.push({ at: clock + ms, run, id });
      return id;
    },
    clearTimer: (id) => {
      timers = timers.filter((t) => t.id !== id);
    },
  });

  /** Moves the clock on, running timers that come due, and lets sends finish. */
  async function wait(ms: number) {
    const until = clock + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers[0];
      if (!next || next.at > until) break;
      timers.shift();
      clock = next.at;
      next.run();
      for (let i = 0; i < 5; i++) await Promise.resolve();
    }
    clock = until;
  }

  /** Pets him `n` times, spaced like real taps. */
  function pet(n: number, gap = 200) {
    const results = [];
    for (let i = 0; i < n; i++) {
      results.push(sender.pet());
      clock += gap;
    }
    return results;
  }

  return { sender, store, sent, totals, wait, pet, pending: () => timers.length };
}

describe('sending pets to the shared count', () => {
  it('sends nothing until someone pets him', async () => {
    const t = setup();
    await t.wait(60_000);
    await t.sender.flush(true);
    expect(t.sent).toEqual([]);
    expect(t.totals).toEqual([]);
  });

  it('sends quick taps together, a moment after the first', async () => {
    const t = setup();
    t.pet(3, 100);
    expect(t.sent).toEqual([]);
    await t.wait(FIRST_SEND_MS);
    expect(t.sent).toEqual([{ count: 3, keepalive: false }]);
    expect(t.totals).toEqual([503]);
    expect(t.store.unsentPets).toBe(0);
  });

  it('later pets wait longer, and never more than 30 go at once', async () => {
    const t = setup();
    t.pet(1);
    await t.wait(FIRST_SEND_MS);
    for (let i = 0; i < 40; i++) {
      t.sender.pet();
      await t.wait(130);
    }
    await t.wait(SEND_EVERY_MS * 4);
    expect(t.sent.every((s) => s.count <= 30)).toBe(true);
    expect(t.sent.reduce((sum, s) => sum + s.count, 0)).toBe(41);
    expect(t.store.unsentPets).toBe(0);
  });

  it('ignores taps faster than a person can tap', () => {
    const t = setup();
    const results = t.pet(12, 50);
    expect(results.filter((r) => r.counted)).toHaveLength(8);
    expect(t.store.myPets).toBe(8);
  });

  it('cheers on the pet that reaches a milestone', () => {
    const t = setup();
    const results = t.pet(10, 300);
    expect(results.map((r) => r.milestone)).toEqual([null, null, null, null, null, null, null, null, null, 10]);
  });

  it('retries a few times, spaced out, then hides everyone’s count', async () => {
    const t = setup({
      send: async () => {
        throw new PetsUnavailable(false);
      },
    });
    t.pet(1);
    await t.wait(FIRST_SEND_MS);
    await t.wait(3000);
    await t.wait(10_000);
    await t.wait(30_000);
    expect(t.sent).toHaveLength(4);
    expect(t.totals).toEqual([null]);
    // Stopped for this visit: no more tries, and the pets stay saved here.
    t.pet(1);
    await t.wait(120_000);
    expect(t.sent).toHaveLength(4);
    expect(t.store.unsentPets).toBe(2);
  });

  it('stops at once when the count isn’t set up', async () => {
    const t = setup({
      send: async () => {
        throw new PetsUnavailable(true);
      },
    });
    t.pet(1);
    await t.wait(FIRST_SEND_MS);
    await t.wait(60_000);
    expect(t.sent).toHaveLength(1);
    expect(t.totals).toEqual([null]);
  });

  it('a failure that recovers carries on normally', async () => {
    let calls = 0;
    const t = setup({
      send: async (count) => {
        calls++;
        if (calls === 1) throw new Error('offline');
        return 100 + count;
      },
    });
    t.pet(2);
    await t.wait(FIRST_SEND_MS);
    await t.wait(3000);
    expect(t.totals).toEqual([102]);
    expect(t.store.unsentPets).toBe(0);
  });

  it('with nowhere to send, counts only your pets', async () => {
    const t = setup({ enabled: false });
    t.pet(3);
    await t.wait(60_000);
    expect(t.sent).toEqual([]);
    expect(t.store.myPets).toBe(3);
    expect(t.pending()).toBe(0);
  });

  it('leaving the page sends what’s left right away', async () => {
    const t = setup();
    t.pet(2);
    await t.sender.flush(true);
    expect(t.sent).toEqual([{ count: 2, keepalive: true }]);
    expect(t.pending()).toBe(0);
  });
});
