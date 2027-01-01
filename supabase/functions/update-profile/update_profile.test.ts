import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { TERMS_VERSION } from '../_shared/domain/config.ts';
import { handleAuthenticated } from '../_shared/endpoint.ts';
import {
  body,
  cleanUp,
  deps,
  newUser,
  NOW,
  ok,
  request,
  result,
  seedCatalog,
  sql,
} from '../_shared/test_support.ts';
import { handleSync } from '../sync/handler.ts';
import { runUpdateProfile, UpdateProfileSchema, type UpdateProfileResponse } from './run.ts';

/* update-profile against the local database with an injected clock (D55). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const hoursAfter = (iso: string, h: number) =>
  new Date(Date.parse(iso) + h * 3_600_000).toISOString();

const update = (token: string | null, payload: unknown, now: string = NOW, method = 'POST') => {
  const req = request(token, payload);
  return handleAuthenticated(
    method === 'POST' ? req : new Request(req.url, { method, headers: req.headers }),
    deps(now),
    UpdateProfileSchema,
    runUpdateProfile,
  );
};
const sync = (token: string, payload: unknown, now: string = NOW) =>
  handleSync(request(token, payload), deps(now));

async function profileOf(res: Response): Promise<UpdateProfileResponse['profile']> {
  if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return ((await res.json()) as UpdateProfileResponse).profile;
}

async function days(userId: string) {
  // A plain array: postgres returns its own Result type.
  return [
    ...(await sql<{ d: string; minutes: number; goal: number; met: boolean }[]>`
    select local_date::text as d, minutes, goal_minutes as goal, goal_met as met
      from public.daily_activity where user_id = ${userId} order by local_date`),
  ];
}

Deno.test({ name: 'update-profile', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step(
      'R27, D22, D57: consent is stamped with the server time and terms version',
      async () => {
        const u = await newUser({ consent: false });
        const p = await profileOf(await update(u.token, { acceptConsent: true }));
        assertEquals(p.consentLearningDataAt, NOW);
        assertEquals(p.termsAcceptedAt, NOW);
        assertEquals(p.ageConfirmedAt, NOW);
        assertEquals(p.termsVersion, TERMS_VERSION);
        assertEquals(p.dailyGoal, 10);
      },
    );

    await t.step('R27: without consent, nothing but the consent is saved (403)', async () => {
      const u = await newUser({ consent: false });
      const res = await update(u.token, { dailyGoal: 20, uiLanguage: 'hy' });
      assertEquals(res.status, 403);
      assertEquals((await res.json()).error.code, 'consent_required');
      const rows = await sql<{ goal: number; lang: string | null; consent: Date | null }[]>`
        select daily_goal_minutes as goal, ui_language as lang, consent_learning_data_at as consent
          from public.profiles where user_id = ${u.id}`;
      assertEquals(
        rows.map((r) => [r.goal, r.lang, r.consent]),
        [[10, null, null]],
      );
      // With the consent in the same request, the goal and language are saved too.
      const p = await profileOf(
        await update(u.token, { acceptConsent: true, dailyGoal: 20, uiLanguage: 'hy' }),
      );
      assertEquals([p.dailyGoal, p.uiLanguage, p.termsVersion], [20, 'hy', TERMS_VERSION]);
    });

    await t.step('D99: Russian is saved as the app language; other languages are refused', async () => {
      const u = await newUser();
      assertEquals((await profileOf(await update(u.token, { uiLanguage: 'ru' }))).uiLanguage, 'ru');
      const res = await update(u.token, { uiLanguage: 'fr' });
      assertEquals(res.status, 400);
    });

    await t.step('D1: a goal set before the first sync changes the profile only', async () => {
      const u = await newUser();
      const p = await profileOf(await update(u.token, { dailyGoal: 15 }));
      assertEquals(p.dailyGoal, 15);
      assertEquals((await days(u.id)).length, 0);
    });

    await t.step(
      "D1, D53: a goal change writes today's row, with 0 minutes if needed",
      async () => {
        const u = await newUser();
        await ok(await sync(u.token, body([])));
        await profileOf(await update(u.token, { dailyGoal: 20 }));
        assertEquals(await days(u.id), [{ d: '2027-01-20', minutes: 0, goal: 20, met: false }]);
      },
    );

    await t.step(
      'D1, D71: lowering the goal can meet today at once; the streak is not touched',
      async () => {
        const u = await newUser();
        // Two lessons today: 8 minutes, below the goal of 10, already a streak day (D71).
        const two = [result(1, { minutesAgo: 40 }), result(2, { minutesAgo: 20 })];
        const before = await ok(await sync(u.token, body(two)));
        assertEquals(before.state.streak.current, 1);
        await profileOf(await update(u.token, { dailyGoal: 5 }));
        assertEquals(await days(u.id), [{ d: '2027-01-20', minutes: 8, goal: 5, met: true }]);
        const streak = await sql<{ current: number }[]>`
        select current from public.streaks where user_id = ${u.id}`;
        assertEquals(
          streak.map((s) => s.current),
          [1],
        );
      },
    );

    await t.step(
      'R30, D71: a lesson just under and exactly at the limit keep their streak after a sync and a profile change',
      async () => {
        // 6 exercises: 30 seconds at least. [seconds, streak the first sync gives]
        for (const [seconds, streak] of [
          [29, 0],
          [30, 1],
        ] as const) {
          const u = await newUser();
          const first = await ok(await sync(u.token, body([result(1, { seconds })])));
          assertEquals(first.verdicts[0]?.status, streak === 0 ? 'progress_only' : 'accepted');
          const seen = [first.state.streak.current];
          seen.push((await ok(await sync(u.token, body([])))).state.streak.current);
          await profileOf(await update(u.token, { dailyGoal: 5, username: `pace_${seconds}` }));
          seen.push((await ok(await sync(u.token, body([])))).state.streak.current);
          assertEquals(seen, [streak, streak, streak]);
        }
      },
    );

    await t.step('D1: sending the same goal again writes no row', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([])));
      await profileOf(await update(u.token, { dailyGoal: 10 }));
      assertEquals((await days(u.id)).length, 0);
    });

    await t.step(
      "D53: a late result gets the goal of the nearest earlier day, not today's",
      async () => {
        const u = await newUser();
        await ok(await sync(u.token, body([])));
        await profileOf(await update(u.token, { dailyGoal: 5 })); // 2027-01-20: goal 5
        const day3 = hoursAfter(NOW, 48);
        await profileOf(await update(u.token, { dailyGoal: 20 }, day3)); // 2027-01-22: goal 20
        // A lesson finished on 2027-01-21, uploaded on 2027-01-22.
        const late = result(1, { now: day3, minutesAgo: 20 * 60 });
        await ok(await sync(u.token, body([late]), day3));
        assertEquals(
          (await days(u.id)).map((d) => [d.d, d.goal, d.met]),
          [
            ['2027-01-20', 5, false],
            ['2027-01-21', 5, false],
            ['2027-01-22', 20, false],
          ],
        );
      },
    );

    await t.step('D55: a user changes only their own profile', async () => {
      const a = await newUser();
      const b = await newUser({ consent: false });
      await profileOf(await update(a.token, { dailyGoal: 20, acceptConsent: true }));
      const rows = await sql<{ goal: number; consent: Date | null }[]>`
        select daily_goal_minutes as goal, consent_learning_data_at as consent
          from public.profiles where user_id = ${b.id}`;
      assertEquals(
        rows.map((r) => [r.goal, r.consent]),
        [[10, null]],
      );
    });

    await t.step('R26, R37, D19, D74: saves username, preset avatar and mute flag', async () => {
      const u = await newUser();
      const p = await profileOf(
        await update(u.token, {
          username: 'David_2026',
          avatarId: 'hills',
          challengePushMuted: true,
        }),
      );
      assertEquals(p.username, 'David_2026');
      assertEquals(p.avatarId, 'hills');
      assertEquals(p.challengePushMuted, true);
      // Same user can change their own letter case.
      const recased = await profileOf(await update(u.token, { username: 'david_2026' }));
      assertEquals(recased.username, 'david_2026');
    });

    await t.step(
      'D80: a rename by David shows the notice until the user saves a username',
      async () => {
        const u = await newUser();
        const tag = crypto.randomUUID().slice(0, 8);
        await profileOf(await update(u.token, { username: `old_${tag}`, avatarId: 'hills' }));
        await sql`select * from admin.rename_username(${u.id}, ${`user_${tag}`})`;

        // The phone reads the profile (here through any update): the notice is on.
        const renamed = await profileOf(await update(u.token, { avatarId: 'waves' }));
        assertEquals([renamed.username, renamed.usernameReset], [`user_${tag}`, true]);
        // A refused name keeps it on.
        assertEquals((await update(u.token, { username: 'ab' })).status, 400);
        const still = await profileOf(await update(u.token, { challengePushMuted: false }));
        assertEquals(still.usernameReset, true);
        // Saving a username, even the one David gave, ends it.
        const chosen = await profileOf(await update(u.token, { username: `new_${tag}` }));
        assertEquals([chosen.username, chosen.usernameReset], [`new_${tag}`, false]);
        const rows = await sql<{ reset: Date | null }[]>`
          select username_reset_at as reset from public.profiles where user_id = ${u.id}`;
        assertEquals(rows[0]?.reset, null);
      },
    );

    await t.step(
      'R37, D19: taken username (any letter case) returns 409 without revealing anything else',
      async () => {
        const a = await newUser();
        const b = await newUser();
        await profileOf(await update(a.token, { username: 'Armen.Am', avatarId: 'sunrise' }));
        const res = await update(b.token, { username: 'armen.am', avatarId: 'waves' });
        assertEquals(res.status, 409);
        const errBody = await res.json();
        assertEquals(errBody, {
          error: { code: 'username_taken', message: 'That username is taken.' },
        });
        // Nothing on B changed when username was taken.
        const rows = await sql<{ username: string | null; avatar_id: string | null }[]>`
          select username::text as username, avatar_id from public.profiles where user_id = ${b.id}`;
        assertEquals(
          rows.map((r) => [r.username, r.avatar_id]),
          [[null, null]],
        );
      },
    );

    await t.step(
      'R37, D19: refuses bad format, offensive and reserved usernames in all three languages',
      async () => {
        const u = await newUser();
        const cases: [string, string][] = [
          ['ab', 'username_length'],
          ['a'.repeat(21), 'username_length'],
          ['arm en', 'username_characters'],
          ['.armen', 'username_dots'],
          ['arm..en', 'username_dots'],
          ['fuck_you', 'username_not_allowed'],
          ['bozi_txa', 'username_not_allowed'],
          ['blyat_1', 'username_not_allowed'],
          ['admin', 'username_not_allowed'],
          ['bible.steps', 'username_not_allowed'],
          ['ekexeci', 'username_not_allowed'],
          ['tserkov', 'username_not_allowed'],
        ];
        for (const [name, expectedCode] of cases) {
          const res = await update(u.token, { username: name });
          assertEquals(res.status, 400, name);
          assertEquals((await res.json()).error.code, expectedCode, name);
        }
      },
    );

    await t.step('R40, D79: saves and forgets this phone’s push token', async () => {
      const a = await newUser();
      const b = await newUser();
      const token = `ExponentPushToken[${a.id.slice(0, 18)}]`;
      const tokens = async () =>
        (
          await sql<{ user_id: string; platform: string }[]>`
          select user_id, platform from public.push_tokens where token = ${token}`
        ).map((r) => `${r.user_id}:${r.platform}`);

      await profileOf(await update(a.token, { pushToken: { token, platform: 'android' } }));
      assertEquals(await tokens(), [`${a.id}:android`]);
      // Saving it again is harmless.
      await profileOf(await update(a.token, { pushToken: { token, platform: 'android' } }));
      assertEquals(await tokens(), [`${a.id}:android`]);

      // The phone signs in to another account: the token moves, A no longer gets B's pushes.
      await profileOf(await update(b.token, { pushToken: { token, platform: 'android' } }));
      assertEquals(await tokens(), [`${b.id}:android`]);

      // Forgetting it removes it wherever it is: it is this phone's token, and the next account
      // forgets one an offline sign-out left behind (D79).
      await profileOf(await update(a.token, { forgetPushToken: token }));
      assertEquals(await tokens(), []);

      for (const bad of [
        { pushToken: { token: 'not-a-token', platform: 'android' } },
        { pushToken: { token, platform: 'web' } },
        { pushToken: { token } },
        { forgetPushToken: 'ExponentPushToken[]' },
      ]) {
        assertEquals((await update(a.token, bad)).status, 400, JSON.stringify(bad));
      }
    });

    await t.step(
      'limits: bad values, unknown fields, nothing to change, auth, method',
      async () => {
        const u = await newUser();
        for (const bad of [
          {},
          { dailyGoal: 7 },
          { uiLanguage: 'fr' },
          { acceptConsent: false },
          { termsVersion: 'x' },
          { avatarId: 'not_an_avatar' },
          { challengePushMuted: 'yes' },
        ]) {
          const res = await update(u.token, bad);
          assertEquals(res.status, 400, JSON.stringify(bad));
          assertEquals((await res.json()).error.code, 'invalid_request');
        }
        // An unknown field is named, so an app newer than the deployed function is easy to spot.
        const unknown = await update(u.token, { termsVersion: 'x', dailyGoal: 5 });
        assertEquals((await unknown.json()).error.message, 'Invalid fields: termsVersion');
        const anon = await update(null, { dailyGoal: 5 });
        assertEquals(anon.status, 401);
        await anon.body?.cancel();
        const get = await update(u.token, { dailyGoal: 5 }, NOW, 'GET');
        assertEquals(get.status, 405);
        await get.body?.cancel();
      },
    );

    await t.step('D92: the badge setting is saved; support itself can never be sent', async () => {
      const u = await newUser();
      assertEquals(
        (await profileOf(await update(u.token, { dailyGoal: 5 }))).showSupporterBadge,
        false,
      );
      const on = await profileOf(await update(u.token, { showSupporterBadge: true }));
      assertEquals(on.showSupporterBadge, true);
      const off = await profileOf(await update(u.token, { showSupporterBadge: false }));
      assertEquals(off.showSupporterBadge, false);
      for (const bad of [
        { supporter: true },
        { isSupporter: true },
        { showSupporterBadge: 'yes' },
      ]) {
        const res = await update(u.token, bad);
        assertEquals(res.status, 400, JSON.stringify(bad));
        await res.body?.cancel();
      }
      const purchases = await sql`select 1 from public.support_purchases where user_id = ${u.id}`;
      assertEquals(purchases.length, 0);
    });
  } finally {
    await cleanUp();
  }
});
