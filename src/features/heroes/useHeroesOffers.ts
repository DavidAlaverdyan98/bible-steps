import { useCallback, useEffect, useState } from 'react';

import type { HeroesOffers, HeroesSource } from './heroesSource';

const ask = (source: HeroesSource): Promise<HeroesOffers> =>
  source.offers().catch((): HeroesOffers => ({ state: 'unavailable' }));

/** D108, H8: the store's Bible Heroes prices, asked for each time the plans open; "Try again" asks again. */
export function useHeroesOffers(source: HeroesSource | null): { offers: HeroesOffers; reload: () => void } {
  const [offers, setOffers] = useState<HeroesOffers>({ state: source ? 'loading' : 'unavailable' });
  useEffect(() => {
    if (!source) return;
    let live = true;
    void ask(source).then((next) => {
      if (live) setOffers(next);
    });
    return () => {
      live = false;
    };
  }, [source]);
  const reload = useCallback(() => {
    if (!source) return;
    setOffers({ state: 'loading' });
    void ask(source).then(setOffers);
  }, [source]);
  return { offers, reload };
}
