import { z } from 'zod';

import type { ConsentRecord } from '@/domain/consent.ts';
import type { GoalMinutes } from '@/domain/config.ts';
import type { Lang, SessionResult } from '@/domain/types.ts';
import type { Result } from '@/lib/result';

/* What the app needs from the server (docs/architecture.md). The Supabase version is in
   supabaseBackend.ts; tests pass a fake. Every reply is checked with Zod before it is used. */

export type Provider = 'apple' | 'google';
/** A token from Apple or Google; Apple's comes with the raw nonce (D56). */
export type IdToken = { provider: Provider; token: string; nonce?: string };

export type ApiError =
  | { kind: 'not_configured' }
  | { kind: 'offline' }
  | { kind: 'unauthorized' }
  | { kind: 'server'; status?: number; code?: string }
  | { kind: 'invalid_reply' };

export type User = { userId: string; email: string | null };

export const ProfileSchema = z.object({
  dailyGoal: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]),
  uiLanguage: z.enum(['hy', 'en']).nullable(),
  consentLearningDataAt: z.string().nullable(),
  termsVersion: z.string().nullable(),
  termsAcceptedAt: z.string().nullable(),
  ageConfirmedAt: z.string().nullable(),
});
export type Profile = ConsentRecord & { dailyGoal: GoalMinutes; uiLanguage: Lang | null };

export type ProfileUpdate = { dailyGoal?: GoalMinutes; uiLanguage?: Lang; acceptConsent?: true };

const VerdictSchema = z.object({
  clientResultId: z.string(),
  status: z.enum(['accepted', 'progress_only', 'rejected']),
  flags: z.array(z.string()),
  localDate: z.string(),
  minutes: z.number(),
});

/** The parts of the sync reply the app uses so far; Task 2.7 keeps the whole snapshot. */
export const SyncReplySchema = z.object({
  verdicts: z.array(VerdictSchema),
  state: z.object({
    dailyGoal: z.number(),
    courses: z.array(
      z.object({
        courseId: z.string(),
        active: z.boolean(),
        currentLessonId: z.string().nullable(),
        completedLessonIds: z.array(z.string()),
      }),
    ),
  }),
});
export type SyncReply = z.infer<typeof SyncReplySchema>;

/** The fields the sync function accepts; it refuses any other (D55). */
export type ResultPayload = Omit<SessionResult, 'sync' | 'flags'>;
export type SyncRequest = { timeZone: string; appVersion: string; results: ResultPayload[] };

export function toPayload(r: SessionResult): ResultPayload {
  const { sync: _sync, flags: _flags, ...payload } = r;
  return payload;
}

export type Backend = {
  /** The user of the session saved on this phone, if any. */
  /**
   * The user of the session saved on this phone: null when there is none or the server refused it;
   * an error when it couldn't be checked (offline), which must not sign the phone out.
   */
  currentUser(): Promise<Result<User | null, ApiError>>;
  signIn(idToken: IdToken): Promise<Result<User, ApiError>>;
  signOut(): Promise<void>;
  readProfile(): Promise<Result<Profile, ApiError>>;
  updateProfile(update: ProfileUpdate): Promise<Result<Profile, ApiError>>;
  deleteAccount(): Promise<Result<true, ApiError>>;
  sync(request: SyncRequest): Promise<Result<SyncReply, ApiError>>;
};
