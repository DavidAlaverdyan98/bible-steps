import type { TransactionSql } from '../_shared/deps.ts';
import { z } from '../_shared/deps.ts';
import { AVATAR_IDS } from '../_shared/domain/avatars.ts';
import { TERMS_VERSION } from '../_shared/domain/config.ts';
import { goalMet } from '../_shared/domain/dailyGoal.ts';
import { LANGUAGES } from '../_shared/domain/languages.ts';
import offensiveData from '../_shared/domain/data/offensive.json' with { type: 'json' };
import reservedData from '../_shared/domain/data/reserved.json' with { type: 'json' };
import { localDateFor } from '../_shared/domain/time.ts';
import {
  checkUsername,
  type UsernameLists,
  type UsernameReason,
} from '../_shared/domain/username.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import * as pushStore from '../_shared/push_store.ts';
import * as store from '../_shared/store.ts';

/* POST /functions/v1/update-profile: daily goal (D1), language, consent (R27, D22, D57),
   username and preset avatar (R26, R37, D19, D74), challenge push mute and this phone's push token
   (R40, D79), and the supporter badge setting (D92). */

/** An Expo push token: `ExponentPushToken[…]` (or the older `ExpoPushToken[…]`). */
const PushTokenSchema = z
  .string()
  .max(512)
  .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$/);

const USERNAME_LISTS: UsernameLists = {
  offensive: offensiveData,
  reserved: reservedData,
};

export const UpdateProfileSchema = z
  .strictObject({
    dailyGoal: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]).optional(),
    uiLanguage: z.enum(LANGUAGES).optional(),
    // The three checkboxes; the server stamps the times and the terms version itself.
    acceptConsent: z.literal(true).optional(),
    username: z.string().optional(),
    avatarId: z.enum(AVATAR_IDS).optional(),
    challengePushMuted: z.boolean().optional(),
    // D92: "Show my badge to others". Whether someone IS a supporter is never sent by the app.
    showSupporterBadge: z.boolean().optional(),
    // R40, D79: saved after the phone allowed notifications; forgotten at sign-out.
    pushToken: z
      .strictObject({ token: PushTokenSchema, platform: z.enum(['ios', 'android']) })
      .optional(),
    forgetPushToken: PushTokenSchema.optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to change.' });

export type UpdateProfileRequest = z.infer<typeof UpdateProfileSchema>;
export type UpdateProfileResponse = { profile: store.Account };

function usernameError(reason: UsernameReason): Outcome<never> {
  switch (reason) {
    case 'length':
      return {
        ok: false,
        status: 400,
        code: 'username_length',
        message: 'Username must be 3 to 20 characters.',
      };
    case 'characters':
      return {
        ok: false,
        status: 400,
        code: 'username_characters',
        message: 'Use only letters, numbers, _ and .',
      };
    case 'dots':
      return {
        ok: false,
        status: 400,
        code: 'username_dots',
        message: 'Username cannot start, end, or repeat dots.',
      };
    case 'offensive':
    case 'reserved':
      return {
        ok: false,
        status: 400,
        code: 'username_not_allowed',
        message: 'This username is not allowed.',
      };
  }
}

export async function runUpdateProfile(
  tx: TransactionSql,
  userId: string,
  input: UpdateProfileRequest,
  now: string,
): Promise<Outcome<UpdateProfileResponse>> {
  // Check the username before writing anything, so a bad name changes nothing.
  if (input.username !== undefined) {
    const checked = checkUsername(input.username, USERNAME_LISTS);
    if (!checked.ok) return usernameError(checked.error);
  }

  // The same lock as sync: a goal change and a sync can't interleave on today's row.
  await store.lockUser(tx, userId);
  const profile = await store.readProfile(tx, userId);
  if (!profile) return { ok: false, status: 404, code: 'no_profile', message: 'No profile.' };
  // R27: nothing but the consent itself is saved before the consent.
  if (!profile.consented && !input.acceptConsent) {
    return { ok: false, status: 403, code: 'consent_required', message: 'Accept the terms first.' };
  }

  // Save the username before other fields: if it is taken, nothing else changes.
  if (input.username !== undefined) {
    const saved = await store.saveUsername(tx, userId, input.username);
    if (saved === 'taken') {
      return {
        ok: false,
        status: 409,
        code: 'username_taken',
        message: 'That username is taken.',
      };
    }
  }

  if (input.acceptConsent) await store.saveConsent(tx, userId, now, TERMS_VERSION);

  if (input.dailyGoal !== undefined && input.dailyGoal !== profile.goal) {
    await store.saveGoal(tx, userId, input.dailyGoal);
    // D1, D53: the new goal applies to today at once, and today's row keeps it, so a late result
    // finds the right goal. Without a saved time zone (no sync yet) there is no day to write.
    const today = profile.timeZone === null ? null : localDateFor(now, profile.timeZone);
    if (today !== null) await saveTodaysGoal(tx, userId, today, input.dailyGoal);
  }
  if (input.uiLanguage !== undefined) await store.saveLanguage(tx, userId, input.uiLanguage);
  if (input.avatarId !== undefined) await store.saveAvatar(tx, userId, input.avatarId);
  if (input.challengePushMuted !== undefined) {
    await store.saveChallengePushMuted(tx, userId, input.challengePushMuted);
  }

  if (input.showSupporterBadge !== undefined) {
    await store.saveShowSupporterBadge(tx, userId, input.showSupporterBadge);
  }

  if (input.forgetPushToken !== undefined) {
    await pushStore.deletePushToken(tx, input.forgetPushToken);
  }
  if (input.pushToken !== undefined) {
    const { token, platform } = input.pushToken;
    await pushStore.savePushToken(tx, userId, token, platform, now);
  }

  const account = await store.readAccount(tx, userId);
  if (!account) return { ok: false, status: 404, code: 'no_profile', message: 'No profile.' };
  return { ok: true, body: { profile: account } };
}

async function saveTodaysGoal(
  tx: TransactionSql,
  userId: string,
  today: string,
  goal: number,
): Promise<void> {
  const days = await store.readDays(tx, userId);
  const row = days.find((d) => d.date === today) ?? {
    date: today,
    minutes: 0,
    sessions: 0,
    goalMinutes: goal,
    goalMet: false,
    protected: false,
  };
  const updated = { ...row, goalMinutes: goal, goalMet: goalMet(row.minutes, goal) };
  // The goal is a personal target only: it can't change the streak, so no replay (D71).
  await store.saveDay(tx, userId, updated);
}
