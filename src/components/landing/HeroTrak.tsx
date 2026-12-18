import React, { useCallback, useMemo, useState } from 'react';
import { SubtrakMascot } from '../SubtrakMascot';
import { PetLine } from './PetLine';
import { usePetCounter } from './usePetCounter';

/**
 * Trak at the top of the landing page, with his pet count under him. The
 * count lives here, not in the page, and Trak's drawing is kept between
 * pets, so a pet redraws only the line under him.
 */
export function HeroTrak({ size }: { size: number }) {
  const { mine, everyone, pet } = usePetCounter();
  const [cheerKey, setCheerKey] = useState(0);
  const petTrak = useCallback(() => {
    if (pet().milestone !== null) setCheerKey((key) => key + 1);
  }, [pet]);

  const trak = useMemo(
    () => (
      <SubtrakMascot
        mood="calm"
        size={size}
        interactive
        trackCursor
        animateEntrance
        onPet={petTrak}
        cheerKey={cheerKey}
      />
    ),
    [size, petTrak, cheerKey]
  );

  return (
    <>
      {trak}
      <PetLine mine={mine} everyone={everyone} />
    </>
  );
}
