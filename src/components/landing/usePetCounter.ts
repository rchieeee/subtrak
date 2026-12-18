import { useEffect, useState } from 'react';
import { SHARED_PETS_ON, sendPets } from '../../lib/backend/trakPets';
import { createPetSender, type PetResult } from '../../lib/petSender';
import { useTrakStore } from '../../store/useTrakStore';

/**
 * Counts pets on the landing page. Your count is saved in this browser; pets
 * go to the shared count in small batches, starting only after you pet him
 * on this visit. Everyone's total shows only once Supabase has answered.
 */
export function usePetCounter(): { mine: number; everyone: number | null; pet: () => PetResult } {
  const mine = useTrakStore((s) => s.myPets);
  const unsent = useTrakStore((s) => s.unsentPets);
  const [total, setTotal] = useState<number | null>(null);
  const [sender] = useState(() =>
    createPetSender({
      enabled: SHARED_PETS_ON,
      send: sendPets,
      myPets: () => useTrakStore.getState().myPets,
      unsentPets: () => useTrakStore.getState().unsentPets,
      addPet: () => useTrakStore.getState().addPet(),
      markSent: (count) => useTrakStore.getState().markSent(count),
      setTotal,
    })
  );

  // Leaving the page sends what's left, so the last pets aren't lost.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const leave = () => {
      if (document.visibilityState === 'hidden') void sender.flush(true);
    };
    document.addEventListener('visibilitychange', leave);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      window.removeEventListener('pagehide', leave);
      sender.dispose();
    };
  }, [sender]);

  // Pets not yet confirmed count on top of the last total Supabase sent.
  return { mine, everyone: total === null ? null : total + unsent, pet: sender.pet };
}
