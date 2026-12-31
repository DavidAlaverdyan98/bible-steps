import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { handleSync } from './handler.ts';
import {
  ANON_KEY,
  body,
  cleanUp,
  deps,
  lessonId,
  minutesBefore,
  newUser,
  NOW,
  ok,
  request,
  result,
  seedCatalog,
  sql,
} from '../_shared/test_support.ts';

/* Every path of the sync function against the local database, with an injected clock (D55).
   Docker and `npx supabase start` must be running; run with npm run functions:test. */

const opts = { sanitizeOps: false, sanitizeResources: false };
const sync = (token: string | null, payload: unknown, now: string = NOW) =>
  handleSync(request(token, payload), deps(now));
const hoursAfter = (iso: string, h: number) =>
  new Date(Date.parse(iso) + h * 3_600_000).toISOString();

async function rows(userId: string) {
  return await sql<
    {
      status: string;
      flags: string[];
      is_repeat: boolean;
      started_at: Date;
      finished_at: Date;
      received_at: Date;
    }[]
  >`
    select status, flags, is_repeat, started_at, finished_at, received_at from public.lesson_results
     where user_id = ${userId} order by finished_at`;
}

Deno.test({ name: 'sync', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step('R29: an empty sync returns the state and saves the first time zone', async () => {
      const u = await newUser();
      const res = await ok(await sync(u.token, body([])));
      assertEquals(res.verdicts, []);
      assertEquals(res.state.timeZone, 'Asia/Yerevan');
      assertEquals(res.state.today, '2027-01-20');
      assertEquals(res.state.dailyGoal, 10);
      assertEquals(res.state.todayMinutes, 0);
      assertEquals(res.state.streak, { current: 0, longest: 0, graceDays: 0 });
      assertEquals(res.state.days, []);
      assertEquals(res.state.courses, []);
      assertEquals(res.state.totals, { lessons: 0, minutes: 0, bestStreak: 0, firstDay: null });
    });

    await t.step(
      'D86: the totals count every official day, also those older than the days sent',
      async () => {
        const u = await newUser();
        // A day long before the 35 days in the reply (written as an earlier sync would have).
        await sql`
          insert into public.daily_activity
            (user_id, local_date, minutes, sessions, goal_minutes, goal_met, protected)
          values (${u.id}, '2026-06-01', 12, 2, 10, true, false)`;
        const res = await ok(await sync(u.token, body([result(1), result(2, { minutesAgo: 2 })])));
        assertEquals(
          res.state.days.map((d) => d.date),
          ['2027-01-20'],
        );
        assertEquals(res.state.totals, {
          lessons: 2,
          minutes: 12 + res.state.todayMinutes,
          bestStreak: res.state.streak.longest,
          firstDay: '2026-06-01',
        });
        // A repeat adds minutes but not another lesson.
        const again = await ok(
          await sync(u.token, body([result(1, { now: hoursAfter(NOW, 1) })]), hoursAfter(NOW, 1)),
        );
        assertEquals(again.state.totals.lessons, 2);
      },
    );

    await t.step(
      'R30, D7, D16: an unlocked lesson at a normal pace is accepted and unlocks the next',
      async () => {
        const u = await newUser();
        const res = await ok(await sync(u.token, body([result(1)])));
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags, v.localDate, v.minutes]),
          [['accepted', [], '2027-01-20', 4]],
        );
        assertEquals(res.state.todayMinutes, 4);
        assertEquals(res.state.days, [
          {
            date: '2027-01-20',
            minutes: 4,
            sessions: 1,
            goalMinutes: 10,
            goalMet: false,
            protected: false,
          },
        ]);
        assertEquals(res.state.courses, [
          {
            courseId: 'fn-test',
            active: true,
            addedAt: NOW,
            currentLessonId: lessonId(2),
            completedLessonIds: [lessonId(1)],
          },
        ]);
      },
    );

    await t.step('R30, D11: too fast is progress only, flagged, and still unlocks', async () => {
      const u = await newUser();
      // 6 exercises: 30 seconds at least (5 s each); 29 is just under.
      const res = await ok(await sync(u.token, body([result(1, { seconds: 29 })])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
        [['progress_only', ['too_fast'], 0]],
      );
      assertEquals(res.state.todayMinutes, 0);
      assertEquals(res.state.courses[0]?.currentLessonId, lessonId(2));
      assertEquals(
        (await rows(u.id)).map((r) => r.flags),
        [['too_fast']],
      );
    });

    await t.step('R30, D10: exactly 5 seconds per exercise is accepted', async () => {
      const u = await newUser();
      const res = await ok(await sync(u.token, body([result(1, { seconds: 30 })])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
        [['accepted', [], 4]],
      );
      assertEquals(res.state.streak.current, 1);
    });

    await t.step(
      'R30, D51: the 11th lesson within an hour is progress only with rate_limit',
      async () => {
        const u = await newUser();
        const eleven = Array.from({ length: 11 }, (_, i) =>
          result(i + 1, { minutesAgo: 40 - i * 3, seconds: 150 }),
        );
        const res = await ok(await sync(u.token, body(eleven)));
        assertEquals(
          res.verdicts.slice(0, 10).every((v) => v.status === 'accepted'),
          true,
        );
        assertEquals(res.verdicts[10]?.flags, ['rate_limit']);
        assertEquals(res.state.todayMinutes, 40);
      },
    );

    await t.step('R30, D11: a locked lesson is rejected and flagged; the row is kept', async () => {
      const u = await newUser();
      const res = await ok(await sync(u.token, body([result(5)])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
        [['rejected', ['locked'], 0]],
      );
      assertEquals(res.state.courses, []);
      assertEquals(
        (await rows(u.id)).map((r) => [r.status, r.flags]),
        [['rejected', ['locked']]],
      );
    });

    await t.step(
      'D46: a lesson the catalog does not know is rejected as unknown_lesson',
      async () => {
        const u = await newUser();
        const res = await ok(await sync(u.token, body([{ ...result(1), lessonId: 'ft-9-99' }])));
        assertEquals(res.verdicts[0]?.flags, ['unknown_lesson']);
      },
    );

    await t.step(
      'D10: a phone 10 minutes fast: accepted at the server time; sent again, the same answer',
      async () => {
        const u = await newUser();
        const fast = result(1, { minutesAgo: -10 });
        const res = await ok(await sync(u.token, body([fast])));
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags, v.localDate, v.minutes]),
          [['accepted', ['future_clock'], '2027-01-20', 4]],
        );
        const [stored] = await rows(u.id);
        assertEquals(stored?.finished_at.toISOString(), NOW);
        assertEquals(stored?.started_at.toISOString(), minutesBefore(NOW, 5));
        assertEquals(stored?.flags, ['future_clock']);
        // Sent again (a lost reply): the first verdict, counted once (D13).
        const again = await ok(await sync(u.token, body([fast, fast]), hoursAfter(NOW, 1)));
        assertEquals(again.verdicts, res.verdicts);
        assertEquals(again.state.todayMinutes, 4);
        assertEquals((await rows(u.id)).length, 1);
      },
    );

    await t.step('D10: a phone a day fast: the lesson counts today, not tomorrow', async () => {
      const u = await newUser();
      const res = await ok(await sync(u.token, body([result(1, { minutesAgo: -24 * 60 })])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.localDate, v.minutes]),
        [['accepted', '2027-01-20', 4]],
      );
      assertEquals(res.state.streak.current, 1);
    });

    await t.step(
      'D10: a slow clock keeps its times: 10 minutes or a day slow is accepted',
      async () => {
        const u = await newUser();
        const res = await ok(
          await sync(
            u.token,
            body([result(1, { minutesAgo: 24 * 60 + 10 }), result(2, { minutesAgo: 20 })]),
          ),
        );
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags, v.localDate]),
          [
            ['accepted', [], '2027-01-19'],
            ['accepted', [], '2027-01-20'],
          ],
        );
      },
    );

    await t.step(
      'D10, D13: two offline lessons from a fast phone both count, once each',
      async () => {
        const u = await newUser();
        const first = result(1, { minutesAgo: -25 });
        const second = result(2, { minutesAgo: -30 });
        const res = await ok(await sync(u.token, body([first, second])));
        assertEquals(
          res.verdicts.map((v) => [v.status, v.minutes]),
          [
            ['accepted', 4],
            ['accepted', 4],
          ],
        );
        assertEquals(res.state.todayMinutes, 8);
        const again = await ok(await sync(u.token, body([second, first])));
        assertEquals(again.state.todayMinutes, 8);
        assertEquals((await rows(u.id)).length, 2);
      },
    );

    await t.step(
      'D10: at 23:55 with a clock 10 minutes fast, the lesson counts for today',
      async () => {
        const u = await newUser();
        // 19:55 UTC is 23:55 in Yerevan; the phone already says 00:05 the next day.
        const late = '2027-01-20T19:55:00.000Z';
        const res = await ok(
          await sync(u.token, body([result(1, { now: late, minutesAgo: -10 })]), late),
        );
        assertEquals(
          res.verdicts.map((v) => [v.status, v.localDate]),
          [['accepted', '2027-01-20']],
        );
        assertEquals(res.state.today, '2027-01-20');
        assertEquals(
          res.state.days.map((d) => [d.date, d.minutes]),
          [['2027-01-20', 4]],
        );
      },
    );

    await t.step(
      'R31, D12, D45: older than 48 hours is progress only, late, and late is not stored',
      async () => {
        const u = await newUser();
        const old = result(1, { minutesAgo: 49 * 60 });
        const res = await ok(await sync(u.token, body([old])));
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
          [['progress_only', ['late'], 0]],
        );
        assertEquals(
          (await rows(u.id)).map((r) => r.flags),
          [[]],
        );
        // Sent again, the same verdict comes back, late included (D13).
        const again = await ok(await sync(u.token, body([old])));
        assertEquals(again.verdicts, res.verdicts);
      },
    );

    await t.step('D9, R39: a repeat counts its minutes and is marked as a repeat', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([result(1, { minutesAgo: 30 })])));
      const res = await ok(await sync(u.token, body([result(1)])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.minutes]),
        [['accepted', 4]],
      );
      assertEquals(res.state.todayMinutes, 8);
      assertEquals(
        (await rows(u.id)).map((r) => r.is_repeat),
        [false, true],
      );
    });

    await t.step('D13: the same result twice gets its first verdict and counts once', async () => {
      const u = await newUser();
      const r = result(1);
      const first = await ok(await sync(u.token, body([r])));
      const second = await ok(await sync(u.token, body([r, r])));
      assertEquals(second.verdicts, first.verdicts);
      assertEquals(second.state.todayMinutes, 4);
      assertEquals((await rows(u.id)).length, 1);
    });

    await t.step(
      'D52, D54, D10: an unreadable time is progress only, stored at its arrival time',
      async () => {
        const u = await newUser();
        const res = await ok(
          await sync(u.token, body([{ ...result(1), startedAt: 'garbled' }, result(2)])),
        );
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags]),
          [
            ['progress_only', ['invalid_time']],
            ['accepted', []],
          ],
        );
        const stored = (await rows(u.id)).find((r) => r.status === 'progress_only');
        assertEquals(stored?.started_at.toISOString(), NOW);
        assertEquals(stored?.received_at.toISOString(), NOW);
      },
    );

    await t.step('R32, D3: a second time zone change on the same day is not saved', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([], 'Asia/Yerevan')));
      const later = hoursAfter(NOW, 2);
      const res = await ok(await sync(u.token, body([], 'Europe/Paris'), later));
      assertEquals(res.state.timeZone, 'Asia/Yerevan');
      const next = await ok(await sync(u.token, body([], 'Europe/Paris'), hoursAfter(NOW, 25)));
      assertEquals(next.state.timeZone, 'Europe/Paris');
      // The change day in the new zone is protected (D50).
      assertEquals(next.state.days, [
        {
          date: '2027-01-21',
          minutes: 0,
          sessions: 0,
          goalMinutes: 10,
          goalMet: false,
          protected: true,
        },
      ]);
      const changes = await sql`select 1 from public.time_zone_changes where user_id = ${u.id}`;
      assertEquals(changes.length, 2);
    });

    await t.step(
      'R10, R11, D71: one short lesson a day makes a streak day; one missed day ends it',
      async () => {
        const u = await newUser();
        for (let day = 0; day < 3; day++) {
          const now = hoursAfter(NOW, day * 24);
          // One lesson of 4 minutes: under the goal of 10, still a streak day.
          const res = await ok(await sync(u.token, body([result(day + 1, { now })]), now));
          assertEquals(res.state.goalMetToday, false);
          assertEquals(res.state.streak, { current: day + 1, longest: day + 1, graceDays: 0 });
        }
        // 2027-01-23 has nothing finished; on the 24th the streak is 0, with no grace day.
        const later = await ok(await sync(u.token, body([]), hoursAfter(NOW, 4 * 24)));
        assertEquals(later.state.streak, { current: 0, longest: 3, graceDays: 0 });
        const saved = await sql<{ current: number; grace_days: number; last: string }[]>`
        select current, grace_days, last_goal_date::text as last
          from public.streaks where user_id = ${u.id}`;
        assertEquals(
          saved.map((s) => [s.current, s.grace_days, s.last]),
          [[0, 0, '2027-01-22']],
        );
      },
    );

    await t.step(
      'D71: a day written during the deploy (sessions still 0) is recounted at the next sync',
      async () => {
        const u = await newUser();
        await ok(await sync(u.token, body([result(1)])));
        // What a sync from before D71 leaves after the migration: the day, with no sessions.
        await sql`update public.daily_activity set sessions = 0 where user_id = ${u.id}`;
        const next = await ok(await sync(u.token, body([]), hoursAfter(NOW, 24)));
        assertEquals(next.state.streak.current, 1);
        assertEquals(
          next.state.days.map((d) => [d.date, d.sessions]),
          [['2027-01-20', 1]],
        );
      },
    );

    await t.step('R31, D11, D71: a result older than 48 hours adds no streak day', async () => {
      const u = await newUser();
      const res = await ok(await sync(u.token, body([result(1, { minutesAgo: 50 * 60 })])));
      assertEquals(
        res.verdicts.map((v) => v.status),
        ['progress_only'],
      );
      assertEquals(res.state.streak.current, 0);
      const stored = await sql<{ sessions: number }[]>`
        select sessions from public.daily_activity where user_id = ${u.id}`;
      assertEquals(
        stored.map((d) => d.sessions),
        [],
      );
    });

    await t.step(
      'D52, D10: times the database cannot store are judged one by one, not a 500',
      async () => {
        const u = await newUser();
        const res = await ok(
          await sync(
            u.token,
            body([
              { ...result(1), startedAt: '0000-01-01T00:00:00Z' },
              { ...result(2), finishedAt: '0001-01-01T00:10:00Z' },
            ]),
          ),
        );
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags]),
          [
            ['progress_only', ['invalid_time']],
            ['progress_only', ['invalid_time']],
          ],
        );
        assertEquals((await rows(u.id)).length, 2);
      },
    );

    await t.step(
      'D52, D101: a lesson result without its lesson ID is held back alone, not stored',
      async () => {
        const u = await newUser();
        const bad = { ...result(1), lessonId: null };
        const res = await ok(await sync(u.token, body([bad])));
        assertEquals([res.verdicts, res.unreadable, res.deferred], [[], [bad.clientResultId], []]);
        assertEquals((await rows(u.id)).length, 0);
      },
    );

    await t.step('D101: one unreadable result never blocks the others', async () => {
      const u = await newUser();
      // Lesson 2 can't be read: lesson 1 before it is judged; lesson 3 after it waits.
      const one = result(1, { minutesAgo: 40 });
      const two = { ...result(2, { minutesAgo: 30 }), exerciseCount: 'six' };
      const three = result(3, { minutesAgo: 20 });
      const res = await ok(await sync(u.token, { ...body([]), results: [one, two, three] }));
      assertEquals(
        res.verdicts.map((v) => [v.clientResultId, v.status]),
        [[one.clientResultId, 'accepted']],
      );
      assertEquals(res.unreadable, [two.clientResultId]);
      assertEquals(res.deferred, [three.clientResultId]);
      assertEquals((await rows(u.id)).length, 1);
      // Lesson 2 done again (the phone sends it alone first): accepted. Then lesson 3, though it
      // finished earlier, is unlocked. Lesson 1 sent again keeps its first verdict (D13).
      const redo = result(2, { minutesAgo: 10 });
      const again = await ok(await sync(u.token, body([redo])));
      assertEquals(
        again.verdicts.map((v) => v.status),
        ['accepted'],
      );
      const rest = await ok(await sync(u.token, body([one, three])));
      assertEquals(
        rest.verdicts.map((v) => v.status),
        ['accepted', 'accepted'],
      );
      assertEquals([rest.unreadable, rest.deferred], [[], []]);
      assertEquals((await rows(u.id)).length, 3);
    });

    await t.step('D101: a new language in a result is accepted with a safe value', async () => {
      const u = await newUser();
      const res = await ok(
        await sync(u.token, { ...body([]), results: [{ ...result(1), lang: 'de' }] }),
      );
      assertEquals([res.verdicts.map((v) => v.status), res.unreadable], [['accepted'], []]);
    });

    await t.step('R31, D12: a result from yesterday, sent today, counts on yesterday', async () => {
      const u = await newUser();
      // 30 hours ago is 2027-01-19 in Yerevan, within the 48-hour window.
      const res = await ok(await sync(u.token, body([result(1, { minutesAgo: 30 * 60 })])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.localDate, v.minutes]),
        [['accepted', '2027-01-19', 4]],
      );
      assertEquals(res.state.todayMinutes, 0);
      assertEquals(
        res.state.days.map((d) => [d.date, d.minutes]),
        [['2027-01-19', 4]],
      );
    });

    await t.step(
      'D53: a day first recorded late takes the nearest earlier goal; today the current',
      async () => {
        const u = await newUser();
        await sql`insert into public.daily_activity (user_id, local_date, minutes, goal_minutes, goal_met, protected)
        values (${u.id}, '2027-01-18', 0, 5, false, false), (${u.id}, '2027-01-20', 0, 20, false, false)`;
        // Two lessons on 2027-01-19 (8 minutes) and three today (12 minutes); the profile goal is 10.
        const late = [0, 1].map((i) => result(i + 1, { minutesAgo: 30 * 60 - i * 15 }));
        const now = [0, 1, 2].map((i) => result(i + 3, { minutesAgo: 60 - i * 15 }));
        const res = await ok(await sync(u.token, body([...late, ...now])));
        assertEquals(
          res.state.days.map((d) => [d.date, d.minutes, d.goalMinutes, d.goalMet]),
          [
            ['2027-01-18', 0, 5, false],
            ['2027-01-19', 8, 5, true],
            ['2027-01-20', 12, 10, true],
          ],
        );
      },
    );

    await t.step('D53: a day before every recorded day uses the current goal', async () => {
      const u = await newUser();
      await sql`insert into public.daily_activity (user_id, local_date, minutes, goal_minutes, goal_met, protected)
        values (${u.id}, '2027-01-20', 0, 20, false, false)`;
      const late = [0, 1, 2].map((i) => result(i + 1, { minutesAgo: 30 * 60 - i * 15 }));
      const res = await ok(await sync(u.token, body(late)));
      assertEquals(res.state.days.find((d) => d.date === '2027-01-19')?.goalMinutes, 10);
    });

    await t.step('D49: a result keeps its stored date after a time zone change', async () => {
      const u = await newUser();
      // 23:30 in Yerevan on 2027-01-19 is 20:30 in Paris on 2027-01-19 and 19:30 UTC.
      const r = {
        ...result(1),
        startedAt: '2027-01-19T19:25:00.000Z',
        finishedAt: '2027-01-19T19:30:00.000Z',
      };
      await ok(await sync(u.token, body([r]), '2027-01-19T19:40:00.000Z'));
      // A day later the zone is Kiritimati (UTC+14), where that finish time is on 2027-01-20. A
      // new lesson on 2027-01-19 there makes the server rebuild that day: the first result stays.
      const second = {
        ...result(2),
        startedAt: '2027-01-19T08:55:00.000Z',
        finishedAt: '2027-01-19T09:00:00.000Z',
        timeZone: 'Pacific/Kiritimati',
      };
      const res = await ok(
        await sync(u.token, body([second], 'Pacific/Kiritimati'), hoursAfter(NOW, 12)),
      );
      assertEquals(res.state.timeZone, 'Pacific/Kiritimati');
      assertEquals(
        res.verdicts.map((v) => v.localDate),
        ['2027-01-19'],
      );
      assertEquals(
        res.state.days.filter((d) => d.minutes > 0).map((d) => [d.date, d.minutes]),
        [['2027-01-19', 8]],
      );
    });

    await t.step("D55: one user never sees or changes another user's data", async () => {
      const a = await newUser();
      const b = await newUser();
      await ok(await sync(a.token, body([result(1)])));
      const res = await ok(await sync(b.token, body([])));
      assertEquals(res.state.todayMinutes, 0);
      assertEquals(res.state.courses, []);
      assertEquals((await rows(b.id)).length, 0);
      assertEquals((await rows(a.id)).length, 1);
    });

    await t.step('D57: old terms prevent uploads until renewed', async () => {
      const u = await newUser();
      await sql`update public.profiles set terms_version = 'old' where user_id = ${u.id}`;
      const res = await sync(u.token, body([result(1)]));
      assertEquals(res.status, 403);
      assertEquals((await res.json()).error.code, 'consent_required');
      assertEquals((await rows(u.id)).length, 0);
    });

    await t.step('R27: an account without consent can send nothing (403)', async () => {
      const u = await newUser({ consent: false });
      const res = await sync(u.token, body([result(1)]));
      assertEquals(res.status, 403);
      assertEquals((await res.json()).error.code, 'consent_required');
      assertEquals((await rows(u.id)).length, 0);
      const zone = await sql`select time_zone from public.profiles where user_id = ${u.id}`;
      assertEquals(
        zone.map((z) => z.time_zone),
        [null],
      );
    });

    await t.step('auth: a missing, invalid or anonymous token is refused', async () => {
      const r1 = await sync(null, body([]));
      const r2 = await sync('not-a-token', body([]));
      const r3 = await sync(ANON_KEY, body([]));
      assertEquals([r1.status, r2.status, r3.status], [401, 401, 401]);
      assertEquals(await r1.json(), { error: { code: 'unauthorized', message: 'Sign in again.' } });
      await r2.body?.cancel();
      await r3.body?.cancel();
    });

    await t.step('limits: more than 50 results, a body over 256 KB, unknown fields', async () => {
      const u = await newUser();
      const many = await sync(u.token, body(Array.from({ length: 51 }, () => result(1))));
      assertEquals(many.status, 400);
      assertEquals((await many.json()).error.code, 'too_many_results');
      const big = await sync(u.token, JSON.stringify({ ...body([]), pad: 'x'.repeat(300_000) }));
      assertEquals(big.status, 413);
      await big.body?.cancel();
      const extra = await sync(u.token, { ...body([]), admin: true });
      assertEquals(extra.status, 400);
      assertEquals((await extra.json()).error.code, 'invalid_request');
      const badZone = await sync(u.token, body([], 'Mars/Olympus'));
      assertEquals(badZone.status, 400);
      await badZone.body?.cancel();
      assertEquals((await rows(u.id)).length, 0);
    });
  } finally {
    await cleanUp();
  }
});
