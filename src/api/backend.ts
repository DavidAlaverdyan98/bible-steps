import { z } from 'zod';

import { AVATAR_IDS, type AvatarId } from '@/domain/avatars.ts';
import type { ConsentRecord } from '@/domain/consent.ts';
import type { GoalMinutes } from '@/domain/config.ts';
import { LANGUAGES } from '@/domain/languages.ts';
import type { Lang, SessionResult } from '@/domain/types.ts';
import type { Result } from '@/lib/result';
import { ReviewDeltaSchema, ServerStateSchema } from '@/state/schemas';

import { SyncChallengesSchema } from './challengesApi';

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
  uiLanguage: z.enum(LANGUAGES).nullable(),
  username: z.string().nullable().default(null),
  avatarId: z.enum(AVATAR_IDS).nullable().default(null),
  challengePushMuted: z.boolean().default(false),
  // D92: missing from servers older than the badge setting: off.
  showSupporterBadge: z.boolean().default(false),
  usernameReset: z.boolean().default(false),
  consentLearningDataAt: z.string().nullable(),
  termsVersion: z.string().nullable(),
  termsAcceptedAt: z.string().nullable(),
  ageConfirmedAt: z.string().nullable(),
});
export type Profile = ConsentRecord & {
  dailyGoal: GoalMinutes;
  uiLanguage: Lang | null;
  username: string | null;
  avatarId: AvatarId | null;
  challengePushMuted: boolean;
  /** D92: "Show my badge to others". */
  showSupporterBadge: boolean;
  /** D80: David renamed the username; ask for a new one until one is saved. */
  usernameReset: boolean;
};

export type ProfileUpdate = {
  dailyGoal?: GoalMinutes;
  uiLanguage?: Lang;
  acceptConsent?: true;
  username?: string;
  avatarId?: AvatarId;
  challengePushMuted?: boolean;
  /** D92: "Show my badge to others". */
  showSupporterBadge?: boolean;
  /** R40, D79: this phone's Expo push token, after the user allowed notifications. */
  pushToken?: { token: string; platform: 'ios' | 'android' };
  /** R40, D79: at sign-out, so this phone stops getting the account's notifications. */
  forgetPushToken?: string;
};

const VerdictSchema = z.object({
  clientResultId: z.string(),
  status: z.enum(['accepted', 'progress_only', 'rejected']),
  flags: z.array(z.string()),
  localDate: z.string(),
  minutes: z.number(),
});

/** The sync reply: a verdict per result sent and the official snapshot (R29). */
export const SyncReplySchema = z.object({
  verdicts: z.array(VerdictSchema),
  /** D64: missing only from a server older than Task 3.4. */
  review: ReviewDeltaSchema.optional(),
  /** D101: results the server couldn't read (kept on the phone); missing from older servers. */
  unreadable: z.array(z.string()).optional(),
  /** D101: lessons behind an unreadable one, not judged yet (sent again later). */
  deferred: z.array(z.string()).optional(),
  /** Step 4 (D78): the challenge summaries ride along; never saved, never failing the reply. */
  state: ServerStateSchema.extend({ challenges: SyncChallengesSchema }),
});
export type SyncReply = z.infer<typeof SyncReplySchema>;

/** A course change sent to the enrollment function (R5). */
export type CourseAction = 'add' | 'remove';
/** The user's courses after a change, as in the sync state. */
export const CoursesReplySchema = z.object({ courses: ServerStateSchema.shape.courses });
export type ServerCourses = z.infer<typeof CoursesReplySchema>['courses'];

/** The fields the sync function accepts; it refuses any other (D55). */
export type ResultPayload = Omit<SessionResult, 'sync' | 'flags' | 'owner'>;
export type SyncRequest = {
  timeZone: string;
  appVersion: string;
  results: ResultPayload[];
  /** D64: the last review change this phone has; left out to get the whole queue. */
  reviewCursor?: number;
};

export function toPayload(r: SessionResult): ResultPayload {
  // D101: `held` is the phone's own note; the server refuses fields it doesn't know.
  const { sync: _sync, flags: _flags, owner: _owner, held: _held, ...payload } = r;
  return payload;
}

export type Backend = {
  /**
   * The user of the session saved on this phone: null when there is none or the server refused it;
   * an error when it couldn't be checked (offline), which must not sign the phone out.
   */
  currentUser(): Promise<Result<User | null, ApiError>>;
  signIn(idToken: IdToken): Promise<Result<User, ApiError>>;
  /** D81: dev-only email/password sign-in; attached only for local http:// Supabase stacks. */
  signInLocalDev?(email: string, password: string): Promise<Result<User, ApiError>>;
  signOut(): Promise<void>;
  readProfile(): Promise<Result<Profile, ApiError>>;
  updateProfile(update: ProfileUpdate): Promise<Result<Profile, ApiError>>;
  deleteAccount(): Promise<Result<true, ApiError>>;
  sync(request: SyncRequest): Promise<Result<SyncReply, ApiError>>;
  /** Adds a course or removes it from the user's courses (progress kept, R5). */
  enroll(courseId: string, action: CourseAction): Promise<Result<ServerCourses, ApiError>>;
  /** After a 401: gets a new access token once. `unauthorized` if the session is gone. */
  refreshSession(): Promise<Result<true, ApiError>>;
};
