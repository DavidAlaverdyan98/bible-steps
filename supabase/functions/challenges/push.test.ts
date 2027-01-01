import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { handleAuthenticated } from '../_shared/endpoint.ts';
import type { Deliver, PushOut } from '../_shared/push.ts';
import {
  body,
  cleanUp,
  deps,
  NOW,
  ok,
  request,
  result,
  seedCatalog,
  sql,
} from '../_shared/test_support.ts';
import { handleSync } from '../sync/handler.ts';
import { runChallenges } from './run.ts';
import { ChallengesSchema } from './schema.ts';
import { befriend, create, okBody, person, plusHours, type User } from './test_helpers.ts';

/* Challenge push notifications (R40, D79): exactly one per join (to the creator) and one per member
   when the target is reached, none when muted, only after the commit; dead tokens are deleted. */

const opts = { sanitizeOps: false, sanitizeResources: false };

/** A deliverer that only records what it was asked to send. */
function recorder(): { deliver: Deliver; sent: PushOut[] } {
  const sent: PushOut[] = [];
  return {
    sent,
    deliver: (pushes) => {
      sent.push(...pushes);
      return Promise.resolve();
    },
  };
}

const callWith = (deliver: Deliver, u: User, payload: unknown, now = NOW) =>
  handleAuthenticated(
    request(u.token, payload),
    { ...deps(now), deliver },
    ChallengesSchema,
    runChallenges,
  );

const syncWith = async (deliver: Deliver, u: User, n: number, minutesAgo: number) =>
  ok(
    await handleSync(request(u.token, body([result(n, { minutesAgo })])), {
      ...deps(NOW),
      deliver,
    }),
  );

let tokenCount = 0;
async function withToken(u: User, language: 'hy' | 'en' | 'ru' = 'en'): Promise<string> {
  const token = `ExponentPushToken[test${++tokenCount}${u.id.slice(0, 8)}]`;
  await sql`insert into public.push_tokens (user_id, token, platform) values (${u.id}, ${token}, 'android')`;
  await sql`update public.profiles set ui_language = ${language} where user_id = ${u.id}`;
  return token;
}

const mute = (u: User) =>
  sql`update public.profiles set challenge_push_muted = true where user_id = ${u.id}`;

const summary = (pushes: PushOut[]) => pushes.map((p) => `${p.userId}:${p.title}`).sort();

Deno.test({ name: 'challenge push notifications', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step('R40: a friend joining sends exactly one notice, to the creator', async () => {
      const a = await person('a');
      const b = await person('b');
      const c = await person('c');
      await befriend(a, b);
      await befriend(a, c);
      const tokenA = await withToken(a, 'hy');
      await withToken(b);
      await withToken(c);
      const made = await create(a, [b, c], plusHours(NOW, -1));
      const rec = recorder();

      await okBody(await callWith(rec.deliver, b, { action: 'join', challengeId: made.id }));
      assertEquals(rec.sent.length, 1);
      assertEquals(rec.sent[0]?.userId, a.id);
      assertEquals(rec.sent[0]?.token, tokenA);
      assertEquals(rec.sent[0]?.challengeId, made.id);
      assertEquals(rec.sent[0]?.title, 'Ձեր մարտահրավերը մեծանում է');

      // Joining again changes nothing and sends nothing.
      await okBody(await callWith(rec.deliver, b, { action: 'join', challengeId: made.id }));
      assertEquals(rec.sent.length, 1);

      // C joining is a second, separate notice to A; B hears nothing.
      await okBody(await callWith(rec.deliver, c, { action: 'join', challengeId: made.id }));
      assertEquals(
        rec.sent.map((p) => p.userId),
        [a.id, a.id],
      );
    });

    await t.step('R40, D99: a creator using the app in Russian gets the notice in Russian', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      await withToken(a, 'ru');
      const made = await create(a, [b], plusHours(NOW, -1));
      const rec = recorder();
      await okBody(await callWith(rec.deliver, b, { action: 'join', challengeId: made.id }));
      assertEquals(rec.sent.map((p) => p.title), ['Ваш челлендж растёт']);
    });

    await t.step('R40: nothing for a muted creator, a refused join, or other actions', async () => {
      const a = await person('a');
      const b = await person('b');
      const x = await person('x');
      await befriend(a, b);
      await withToken(a);
      await withToken(x);
      await mute(a);
      const made = await create(a, [b], plusHours(NOW, -1));
      const rec = recorder();
      await okBody(await callWith(rec.deliver, b, { action: 'join', challengeId: made.id }));
      // X was never invited: refused, no notice.
      const refused = await callWith(rec.deliver, x, { action: 'join', challengeId: made.id });
      assertEquals(refused.status, 404);
      await okBody(await callWith(rec.deliver, a, { action: 'list' }));
      assertEquals(rec.sent, []);
    });

    await t.step('R40: the target reached → one notice to each joined member, once', async () => {
      const a = await person('a');
      const b = await person('b');
      const c = await person('c');
      const d = await person('d');
      await befriend(a, b);
      await befriend(a, c);
      await befriend(a, d);
      for (const u of [a, b, c, d]) await withToken(u);
      await mute(c);
      const made = await create(a, [b, c, d], plusHours(NOW, -3));
      const quiet = recorder();
      await okBody(
        await callWith(
          quiet.deliver,
          b,
          { action: 'join', challengeId: made.id },
          plusHours(NOW, -3),
        ),
      );
      await okBody(
        await callWith(
          quiet.deliver,
          c,
          { action: 'join', challengeId: made.id },
          plusHours(NOW, -3),
        ),
      );
      // D stays invited.
      await sql`update public.challenges set target_points = 2 where id = ${made.id}`;

      const rec = recorder();
      await syncWith(rec.deliver, b, 1, 60);
      assertEquals(rec.sent, []);
      await syncWith(rec.deliver, a, 1, 30);
      // A and B joined and didn't mute; C muted; D only invited.
      assertEquals(
        summary(rec.sent),
        [a.id, b.id].map((id) => `${id}:You did it together!`).sort(),
      );

      // More points after the target change nothing.
      await syncWith(rec.deliver, b, 2, 20);
      assertEquals(rec.sent.length, 2);
    });

    await t.step('R40, D79: notices of a transaction that fails are never sent', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      await withToken(a);
      const made = await create(a, [b], plusHours(NOW, -1));
      const rec = recorder();
      // The real join runs, collects its notice, then the transaction fails before the commit.
      const res = await handleAuthenticated(
        request(b.token, { action: 'join', challengeId: made.id }),
        { ...deps(NOW), deliver: rec.deliver },
        ChallengesSchema,
        async (tx, userId, input, now) => {
          const joined = await runChallenges(tx, userId, input, now);
          assertEquals(joined.ok && joined.pushes?.length, 1);
          await tx`select 1 / 0`;
          return joined;
        },
      );
      assertEquals(res.status, 500);
      assertEquals(rec.sent, []);
      const [row] = await sql<{ status: string }[]>`
        select status from public.challenge_members
         where challenge_id = ${made.id} and user_id = ${b.id}`;
      assertEquals(row?.status, 'invited');
    });
  } finally {
    await cleanUp();
  }
});
