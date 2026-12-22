import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { KeyValue } from '@/data/keyValue';
import { deviceKeyValue, jsonStorage } from '@/data/storage';
import { log } from '@/lib/log';

import { reportHydration } from './hydrationErrors';

/* D92: the lamp each account chose on this phone. Kept per account, so someone else signing in
   here doesn't get it; kept through sign-out; forgotten when the account is deleted. Phone only:
   no server copy (docs/progress/backlog.md). */

export type LampChoiceData = { byUser: Record<string, string> };

export type LampChoice = LampChoiceData & {
  choose: (userId: string, lampId: string) => void;
  /** R28: the account was deleted. */
  forget: (userId: string) => void;
};

const LampChoiceSchema = z.object({ byUser: z.record(z.string(), z.string()) });

/** D43: a saved choice that fails the check is dropped; the hero shows the original lamp. */
export function mergeLampChoice(saved: unknown, current: LampChoice): LampChoice {
  if (saved === undefined) return current;
  const parsed = LampChoiceSchema.safeParse(saved);
  if (!parsed.success) {
    log.warn('Saved lamp choice failed the check; using the original lamp (D43)');
    return current;
  }
  return { ...current, byUser: parsed.data.byUser };
}

export function createLampChoiceStore(kv: KeyValue) {
  return create<LampChoice>()(
    persist(
      (set) => ({
        byUser: {},
        choose: (userId, lampId) => set((s) => ({ byUser: { ...s.byUser, [userId]: lampId } })),
        forget: (userId) =>
          set((s) => {
            if (!(userId in s.byUser)) return s;
            const byUser = { ...s.byUser };
            delete byUser[userId];
            return { byUser };
          }),
      }),
      {
        name: 'lampChoice',
        onRehydrateStorage: reportHydration('lampChoice'),
        version: 1,
        storage: jsonStorage<LampChoiceData>(kv),
        partialize: (s): LampChoiceData => ({ byUser: s.byUser }),
        merge: mergeLampChoice,
      },
    ),
  );
}

export const useLampChoice = createLampChoiceStore(deviceKeyValue);
