import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { AVATAR_IDS, type AvatarId } from '@/domain/avatars.ts';
import { GOAL_OPTIONS, TERMS_VERSION, type GoalMinutes } from '@/domain/config.ts';
import type { ConsentNeed } from '@/domain/consent.ts';
import { LANGUAGES } from '@/domain/languages.ts';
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
/** The server-confirmed social profile fields cached on this phone (R26, Step 4). */
export type SocialProfile = {
  username: string | null;
  avatarId: AvatarId | null;
  challengePushMuted: boolean;
  /** D80: David renamed the username; Friends and Profile ask for a new one until one is saved. */
  usernameReset: boolean;
};

export type AccountData = {
  acceptedVersion?: string | null;
  userId: string | null;
  email: string | null;
  /** null: signed out. 'none': signed in with consent. Otherwise S11 must ask first (D57, D58). */
  consent: ConsentNeed | null;
  username: string | null;
  avatarId: AvatarId | null;
  challengePushMuted: boolean;
  usernameReset: boolean;
  /** A goal or language change not yet saved on the server (sent at the next chance). */
  profileToSend: ProfileChange | null;
  /** Course changes not yet saved on the server, oldest first; one per course. */
  coursesToSend: CourseChange[];
  /** R40, D79: notifications were offered after a first challenge (asked once per sign-in). */
  pushAsked: boolean;
  /** R40, D79: this phone's Expo push token as saved on the server; forgotten at sign-out. */
  pushToken: string | null;
  /** When `pushToken` was last saved, so it is sent again once a day (D79). */
  pushTokenSavedAt: string | null;
  /** D79: a token a sign-out couldn't forget (offline); the next account on this phone forgets it. */
  pushToForget: string | null;
  /** D104: an existing account: Home explains about old saved lessons before they are sent. */
  savedLessonsNote: boolean;
};

export type Account = AccountData & {
  /** D57: never restored from disk. Only a current server check permits uploads. */
  checked: boolean;
  signedIn: (userId: string, email: string | null, consent: ConsentNeed) => void;
  consentGiven: () => void;
  setProfile: (profile: SocialProfile) => void;
  queueProfile: (change: ProfileChange) => void;
  profileSent: (sent: ProfileChange) => void;
  /** Signed in: the last change of a course replaces an earlier one that wasn't sent. */
  queueCourse: (change: CourseChange) => void;
  /** Saved, or refused for good: dropped unless the course changed again meanwhile. */
  courseSent: (sent: CourseChange) => void;
  markPushAsked: () => void;
  pushTokenSaved: (token: string | null, at?: string) => void;
  /** Kept through sign-out: set after `resetAll`, cleared once forgotten. */
  rememberPushToForget: (token: string | null) => void;
  /** D104: the note before saved lessons go to an existing account (on), or its OK (off). */
  setSavedLessonsNote: (on: boolean) => void;
  /** Signed out: forgets the account (D59). */
  resetAll: () => void;
};

export const ACCOUNT_VERSION = 2;

export const SIGNED_OUT: AccountData = {
  userId: null,
  email: null,
  consent: null,
  username: null,
  avatarId: null,
  challengePushMuted: false,
  usernameReset: false,
  profileToSend: null,
  coursesToSend: [],
  pushAsked: false,
  pushToken: null,
  pushTokenSavedAt: null,
  pushToForget: null,
  savedLessonsNote: false,
};

const AccountDataSchema = z.object({
  userId: z.string().nullable(),
  email: z.string().nullable(),
  acceptedVersion: z.string().nullable().catch(null),
  consent: z.enum(['none', 'first', 'new_terms']).nullable(),
  username: z.string().nullable().default(null),
  avatarId: z.enum(AVATAR_IDS).nullable().default(null),
  challengePushMuted: z.boolean().default(false),
  // Missing in accounts saved before Task 4.7.
  usernameReset: z.boolean().default(false),
  profileToSend: z
    .object({
      dailyGoal: z
        .number()
        .refine((n): n is GoalMinutes => (GOAL_OPTIONS as readonly number[]).includes(n))
        .optional(),
      uiLanguage: z.enum(LANGUAGES).optional(),
    })
    .nullable(),
  // Missing in accounts saved before Step 3.
  coursesToSend: z
    .array(z.object({ courseId: z.string().min(1), action: z.enum(['add', 'remove']) }))
    .default([]),
  // Missing in accounts saved before Task 4.6.
  pushAsked: z.boolean().default(false),
  pushToken: z.string().nullable().default(null),
  pushTokenSavedAt: z.string().nullable().default(null),
  pushToForget: z.string().nullable().default(null),
  // Missing in accounts saved before D104.
  savedLessonsNote: z.boolean().default(false),
});

/** D31: upgrades a v1 account snapshot (before Step 4 usernames/avatars) without losing data. */
export function migrateAccount(saved: unknown, version: number): AccountData {
  if (typeof saved !== 'object' || saved === null) return saved as AccountData;
  if (version < 2) {
    return {
      username: null,
      avatarId: null,
      challengePushMuted: false,
      ...(saved as Record<string, unknown>),
    } as AccountData;
  }
  return saved as AccountData;
}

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
    checked: false,
    consent:
      rest.consent === 'none' && rest.acceptedVersion && rest.acceptedVersion !== TERMS_VERSION
        ? 'new_terms'
        : rest.consent,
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
        checked: false,
        signedIn: (userId, email, consent) =>
          set({
            userId,
            email,
            consent,
            checked: true,
            acceptedVersion: consent === 'none' ? TERMS_VERSION : null,
          }),
        consentGiven: () => set({ consent: 'none', checked: true, acceptedVersion: TERMS_VERSION }),
        setProfile: ({ username, avatarId, challengePushMuted, usernameReset }) =>
          set((s) =>
            s.userId === null ? s : { username, avatarId, challengePushMuted, usernameReset },
          ),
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
        markPushAsked: () => set((s) => (s.userId === null ? s : { pushAsked: true })),
        pushTokenSaved: (token, at) =>
          set((s) =>
            s.userId === null
              ? s
              : { pushToken: token, pushTokenSavedAt: token ? (at ?? null) : null },
          ),
        rememberPushToForget: (token) => set({ pushToForget: token }),
        setSavedLessonsNote: (savedLessonsNote) => set({ savedLessonsNote }),
        resetAll: () => set({ ...SIGNED_OUT, checked: false, acceptedVersion: null }),
      }),
      {
        name: 'account',
        onRehydrateStorage: reportHydration('account'),
        version: ACCOUNT_VERSION,
        migrate: migrateAccount,
        storage: jsonStorage<AccountData>(kv),
        partialize: ({
          acceptedVersion,
          userId,
          email,
          consent,
          username,
          avatarId,
          challengePushMuted,
          usernameReset,
          profileToSend,
          coursesToSend,
          pushAsked,
          pushToken,
          pushTokenSavedAt,
          pushToForget,
          savedLessonsNote,
        }) => ({
          acceptedVersion: acceptedVersion ?? null,
          userId,
          email,
          consent,
          username,
          avatarId,
          challengePushMuted,
          usernameReset,
          profileToSend,
          coursesToSend,
          pushAsked,
          pushToken,
          pushTokenSavedAt,
          pushToForget,
          savedLessonsNote,
        }),
        merge: mergeAccount,
      },
    ),
  );
}

export const useAccount = createAccountStore(deviceKeyValue);
