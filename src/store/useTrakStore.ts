import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStateStorage } from './useSubscriptionStore';

/**
 * Trak's own little memory, kept on this device: whether his sounds are on,
 * how many times you have petted him on the landing page, and how many of
 * those pets haven't reached the shared count yet.
 */
interface TrakState {
  soundsOn: boolean;
  myPets: number;
  unsentPets: number;
  setSoundsOn: (on: boolean) => void;
  addPet: () => void;
  /** Pets the shared count has confirmed. */
  markSent: (count: number) => void;
  resetTrak: () => void;
  restoreTrak: (snapshot: TrakSnapshot) => void;
}

export interface TrakSnapshot {
  soundsOn: boolean;
  myPets: number;
  unsentPets: number;
}

const FRESH: TrakSnapshot = { soundsOn: true, myPets: 0, unsentPets: 0 };

export const useTrakStore = create<TrakState>()(
  persist(
    (set) => ({
      ...FRESH,
      setSoundsOn: (on) => set({ soundsOn: on }),
      addPet: () => set((s) => ({ myPets: s.myPets + 1, unsentPets: s.unsentPets + 1 })),
      markSent: (count) => set((s) => ({ unsentPets: Math.max(0, s.unsentPets - count) })),
      resetTrak: () => set({ ...FRESH }),
      restoreTrak: (snapshot) => set({ ...snapshot }),
    }),
    {
      name: 'subtrak-trak-v1',
      storage: createJSONStorage(() => safeStateStorage),
      partialize: (s) => ({ soundsOn: s.soundsOn, myPets: s.myPets, unsentPets: s.unsentPets }),
    }
  )
);

export function trakSnapshot(): TrakSnapshot {
  const { soundsOn, myPets, unsentPets } = useTrakStore.getState();
  return { soundsOn, myPets, unsentPets };
}
