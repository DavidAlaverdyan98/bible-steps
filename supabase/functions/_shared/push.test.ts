import { assertEquals } from 'jsr:@std/assert@1.0.19';

import {
  checkReceipts,
  pushDeliverer,
  type ExpoMessage,
  type ExpoTicket,
  type PushOut,
  type PushSender,
} from './push.ts';
import { cleanUp, newUser, NOW, sql } from './test_support.ts';

/* Expo push delivery and receipt checking (R40, D79): tickets saved, dead tokens deleted. */

const opts = { sanitizeOps: false, sanitizeResources: false };
const plusHours = (iso: string, hours: number) =>
  new Date(Date.parse(iso) + hours * 3_600_000).toISOString();

let tokenCount = 0;
async function withToken(userId: string): Promise<string> {
  const token = `ExponentPushToken[shared${++tokenCount}${userId.slice(0, 8)}]`;
  await sql`insert into public.push_tokens (user_id, token, platform) values (${userId}, ${token}, 'android')`;
  return token;
}

/** A fake Expo: answers each message with the ticket `ticketFor` gives. */
function fakeExpo(
  ticketFor: (m: ExpoMessage, i: number) => ExpoTicket,
  receipts: Record<string, unknown> = {},
): PushSender & { messages: ExpoMessage[]; asked: string[] } {
  const messages: ExpoMessage[] = [];
  const asked: string[] = [];
  return {
    messages,
    asked,
    send: (batch) => {
      const start = messages.length;
      messages.push(...batch);
      return Promise.resolve(batch.map((m, i) => ticketFor(m, start + i)));
    },
    receipts: (ids) => {
      asked.push(...ids);
      return Promise.resolve(
        Object.fromEntries(ids.filter((id) => id in receipts).map((id) => [id, receipts[id]])),
      );
    },
  };
}

const tokensOf = async (userId: string) =>
  (
    await sql<
      { token: string }[]
    >`select token from public.push_tokens where user_id = ${userId} order by token`
  ).map((r) => r.token);

const ticketsOf = async (userId: string) =>
  (
    await sql<
      { ticket_id: string }[]
    >`select ticket_id from public.push_tickets where user_id = ${userId} order by ticket_id`
  ).map((r) => r.ticket_id);

const out = (userId: string, token: string): PushOut => ({
  userId,
  token,
  title: 't',
  body: 'b',
  challengeId: crypto.randomUUID(),
});

Deno.test({ name: 'push delivery and receipts', ...opts }, async (t) => {
  try {
    await t.step(
      'R40: tickets are saved; a token Expo rejects as unregistered is deleted',
      async () => {
        const a = await newUser();
        const live = await withToken(a.id);
        const gone = await withToken(a.id);
        const id = crypto.randomUUID();
        const expo = fakeExpo((m) =>
          m.to === gone
            ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
            : { status: 'ok', id },
        );
        await pushDeliverer(sql, expo, () => new Date(NOW))([out(a.id, live), out(a.id, gone)]);
        assertEquals(
          expo.messages.map((m) => [m.channelId, m.data.kind]),
          [
            ['challenges', 'challenge'],
            ['challenges', 'challenge'],
          ],
        );
        assertEquals(await tokensOf(a.id), [live]);
        assertEquals(await ticketsOf(a.id), [id]);
      },
    );

    await t.step(
      'R40: receipts after 15 minutes delete dead tokens and the checked tickets',
      async () => {
        const a = await newUser();
        const live = await withToken(a.id);
        const dead = await withToken(a.id);
        const [t1, t2, t3, t4] = [1, 2, 3, 4].map(() => crypto.randomUUID());
        await sql`insert into public.push_tickets (ticket_id, user_id, token, created_at) values
        (${t1!}, ${a.id}, ${live}, ${plusHours(NOW, -1)}),
        (${t2!}, ${a.id}, ${dead}, ${plusHours(NOW, -1)}),
        (${t3!}, ${a.id}, ${live}, ${plusHours(NOW, -0.1)}),
        (${t4!}, ${a.id}, ${live}, ${plusHours(NOW, -30)})`;
        const expo = fakeExpo(() => ({ status: 'ok', id: 'unused' }), {
          [t1!]: { status: 'ok' },
          [t2!]: { status: 'error', details: { error: 'DeviceNotRegistered' } },
        });
        await checkReceipts(sql, expo, NOW);
        // t3 is too new to ask about; t4 is past 24 hours and simply dropped.
        assertEquals(expo.asked.includes(t3!), false);
        assertEquals(expo.asked.includes(t4!), false);
        assertEquals(await tokensOf(a.id), [live]);
        assertEquals(await ticketsOf(a.id), [t3!]);
      },
    );

    await t.step('R26: push failures log only fixed categories for sends and receipts', async () => {
      const a = await newUser();
      const token = await withToken(a.id);
      await sql`insert into public.push_tickets (ticket_id, user_id, token, created_at)
        values (${crypto.randomUUID()}, ${a.id}, ${token}, ${plusHours(NOW, -1)})`;
      const logs: unknown[][] = [];
      const original = console.error;
      try {
        console.error = (...args) => logs.push(args);
        const broken: PushSender = {
          send: () => Promise.reject(new Error('private-marker')),
          receipts: () => Promise.reject(new Error('expo_http_503')),
        };
        await pushDeliverer(sql, broken, () => new Date(NOW))([out(a.id, token)]);
        assertEquals(logs, [
          ['push send failed', 'unknown'],
          ['push receipts failed', 'provider_http'],
        ]);
      } finally {
        console.error = original;
      }
    });

    await t.step('R40: a failing Expo never throws', async () => {
      const a = await newUser();
      const token = await withToken(a.id);
      const broken: PushSender = {
        send: () => Promise.reject(new Error('expo_http_503')),
        receipts: () => Promise.reject(new Error('expo_http_503')),
      };
      await pushDeliverer(sql, broken, () => new Date(NOW))([out(a.id, token)]);
      assertEquals(await tokensOf(a.id), [token]);
    });
  } finally {
    await cleanUp();
  }
});
