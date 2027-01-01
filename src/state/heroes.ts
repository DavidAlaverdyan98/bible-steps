import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { HeroesAccessSchema, type HeroesAccessInfo } from '@/api/heroesApi';
import type { KeyValue } from '@/data/keyValue';
import { deviceKeyValue, jsonStorage } from '@/data/storage';
import { heroesOpen } from '@/domain/heroAccess.ts';
import { log } from '@/lib/log';

import { reportHydration } from './hydrationErrors';

/* D108: the last Bible Heroes access the server confirmed on this phone, for offline use (seven
   days at most, never past the paid date). Never a store proof: proofs are read from the store each
   time. `owner` is the account it was checked for, or null for a guest; another account, or
   signing out, clears it. */

export type HeroesData = { access: HeroesAccessInfo | null; owner: string | null };

export type HeroesStore = HeroesData & {
  set: (access: HeroesAccessInfo | null, owner: string | null) => void;
  clear: () => void;
};

const HeroesDataSchema = z.object({
  access: HeroesAccessSchema.nullable(),
  owner: z.string().nullable(),
});

/** D43: a saved value that fails the check is dropped (locked until the next server check). */
export function mergeHeroes(saved: unknown, current: HeroesStore): HeroesStore {
  if (saved === undefined) return current;
  const parsed = HeroesDataSchema.safeParse(saved);
  if (!parsed.success) {
    log.warn('Saved Heroes access failed the check; it is checked again (D43)');
    return current;
  }
  return { ...current, ...parsed.data };
}

export function createHeroesStore(kv: KeyValue) {
  return create<HeroesStore>()(
    persist(
      (set) => ({
        access: null,
        owner: null,
        set: (access, owner) => set({ access, owner }),
        clear: () => set({ access: null, owner: null }),
      }),
      {
        name: 'heroesAccess',
        onRehydrateStorage: reportHydration('heroesAccess'),
        version: 1,
        storage: jsonStorage<HeroesData>(kv),
        partialize: (s): HeroesData => ({ access: s.access, owner: s.owner }),
        merge: mergeHeroes,
      },
    ),
  );
}

export const useHeroes = createHeroesStore(deviceKeyValue);

/** D108: whether paid Heroes lessons open now, for this account (or guest), on this phone. */
export function heroesUnlockedFor(
  s: HeroesData,
  userId: string | null,
  now: string,
): boolean {
  if (!s.access || s.owner !== userId) return false;
  return heroesOpen(s.access, now);
}
