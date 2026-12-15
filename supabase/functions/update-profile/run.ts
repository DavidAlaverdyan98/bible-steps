import type { TransactionSql } from '../_shared/deps.ts';
import { z } from '../_shared/deps.ts';
import { TERMS_VERSION } from '../_shared/domain/config.ts';
import { goalMet } from '../_shared/domain/dailyGoal.ts';
import { localDateFor } from '../_shared/domain/time.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import * as store from '../_shared/store.ts';

/* POST /functions/v1/update-profile: daily goal (D1), language, consent (R27, D22, D57). */

export const UpdateProfileSchema = z
  .strictObject({
    dailyGoal: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]).optional(),
    uiLanguage: z.enum(['hy', 'en']).optional(),
    // The three checkboxes; the server stamps the times and the terms version itself.
    acceptConsent: z.literal(true).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to change.' });

export type UpdateProfileRequest = z.infer<typeof UpdateProfileSchema>;
export type UpdateProfileResponse = { profile: store.Account };

export async function runUpdateProfile(
  tx: TransactionSql,
  userId: string,
  input: UpdateProfileRequest,
  now: string,
): Promise<Outcome<UpdateProfileResponse>> {
  // The same lock as sync: a goal change and a sync can't interleave on today's row.
  await store.lockUser(tx, userId);
  const profile = await store.readProfile(tx, userId);
  if (!profile) return { ok: false, status: 404, code: 'no_profile', message: 'No profile.' };
  // R27: nothing but the consent itself is saved before the consent.
  if (!profile.consented && !input.acceptConsent) {
    return { ok: false, status: 403, code: 'consent_required', message: 'Accept the terms first.' };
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
