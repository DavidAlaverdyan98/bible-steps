import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { GOAL_OPTIONS, type GoalMinutes } from '@/domain/config.ts';
import type { ConsentNeed } from '@/domain/consent.ts';
import type { Lang } from '@/domain/types.ts';
import type { KeyValue } from '@/data/keyValue';
import { deviceKeyValue, jsonStorage } from '@/data/storage';
import { log } from '@/lib/log';

import { reportHydration } from './hydrationErrors';

/* Who is signed in on this phone (R25–R27). The Supabase session itself is saved by the Supabase
   client; this store keeps what the app needs to decide screens offline. */

export type ProfileChange = { dailyGoal?: GoalMinutes; uiLanguage?: Lang };
/** A course added or removed on this phone, not yet saved on the server (R5). */
export type CourseChange = { courseId: string; action: 'add' | 'remove' };

export type AccountData = {
  userId: string | null;
  email: string | null;
  /** null: signed out. 'none': signed in with consent. Otherwise S11 must ask first (D57, D58). */
  consent: ConsentNeed | null;
  /** A goal or language change not yet saved on the server (sent at the next chance). */
  profileToSend: ProfileChange | null;
  /** Course changes not yet saved on the server, oldest first; one per course. */
  coursesToSend: CourseChange[];
};

export type Account = AccountData & {
  signedIn: (userId: string, email: string | null, consent: ConsentNeed) => void;
  consentGiven: () => void;
  queueProfile: (change: ProfileChange) => void;
  profileSent: (sent: ProfileChange) => void;
  /** Signed in: the last change of a course replaces an earlier one that wasn't sent. */
  queueCourse: (change: CourseChange) => void;
  /** Saved, or refused for good: dropped unless the course changed again meanwhile. */
  courseSent: (sent: CourseChange) => void;
  /** Signed out: forgets the account (D59). */
  resetAll: () => void;
};

export const ACCOUNT_VERSION = 1;

export const SIGNED_OUT: AccountData = {
  userId: null,
  email: null,
  consent: null,
  profileToSend: null,
  coursesToSend: [],
};

const AccountDataSchema = z.object({
  userId: z.string().nullable(),
  email: z.string().nullable(),
  consent: z.enum(['none', 'first', 'new_terms']).nullable(),
  profileToSend: z
    .object({
      dailyGoal: z
        .number()
        .refine((n): n is GoalMinutes => (GOAL_OPTIONS as readonly number[]).includes(n))
        .optional(),
      uiLanguage: z.enum(['hy', 'en']).optional(),
    })
    .nullable(),
  // Missing in accounts saved before Step 3.
  coursesToSend: z
    .array(z.object({ courseId: z.string().min(1), action: z.enum(['add', 'remove']) }))
    .default([]),
});

/** D43: a saved account that fails the check counts as signed out (the next sign-in fixes it). */
export function mergeAccount(saved: unknown, current: Account): Account {
  if (saved === undefined) return current;
  const parsed = AccountDataSchema.safeParse(saved);
  if (!parsed.success) {
    log.warn('Saved account failed the check; signed out (D43)');
    return current;
  }
  const { profileToSend, ...rest } = parsed.data;
  return {
    ...current,
    ...rest,
    profileToSend: profileToSend
      ? {
          ...(profileToSend.dailyGoal !== undefined && {
            dailyGoal: profileToSend.dailyGoal as GoalMinutes,
          }),
          ...(profileToSend.uiLanguage !== undefined && { uiLanguage: profileToSend.uiLanguage }),
        }
      : null,
  };
}

export function createAccountStore(kv: KeyValue) {
  return create<Account>()(
    persist(
      (set) => ({
        ...SIGNED_OUT,
        signedIn: (userId, email, consent) => set({ userId, email, consent }),
        consentGiven: () => set({ consent: 'none' }),
        queueProfile: (change) =>
          set((s) =>
            s.userId === null ? s : { profileToSend: { ...s.profileToSend, ...change } },
          ),
        profileSent: (sent) =>
          set((s) => {
            if (!s.profileToSend) return s;
            // Keep any field that changed again while the request was on its way.
            const left = { ...s.profileToSend };
            if (left.dailyGoal === sent.dailyGoal) delete left.dailyGoal;
            if (left.uiLanguage === sent.uiLanguage) delete left.uiLanguage;
            return { profileToSend: Object.keys(left).length > 0 ? left : null };
          }),
        queueCourse: (change) =>
          set((s) =>
            s.userId === null
              ? s
              : {
                  coursesToSend: [
                    ...s.coursesToSend.filter((c) => c.courseId !== change.courseId),
                    change,
                  ],
                },
          ),
        courseSent: (sent) =>
          set((s) => ({
            coursesToSend: s.coursesToSend.filter(
              (c) => c.courseId !== sent.courseId || c.action !== sent.action,
            ),
          })),
        resetAll: () => set({ ...SIGNED_OUT }),
      }),
      {
        name: 'account',
        onRehydrateStorage: reportHydration('account'),
        version: ACCOUNT_VERSION,
        storage: jsonStorage<AccountData>(kv),
        partialize: ({ userId, email, consent, profileToSend, coursesToSend }) => ({
          userId,
          email,
          consent,
          profileToSend,
          coursesToSend,
        }),
        merge: mergeAccount,
      },
    ),
  );
}

export const useAccount = createAccountStore(deviceKeyValue);
