import type { Sql, TransactionSql } from './deps.ts';
import { z } from './deps.ts';
import {
  CHALLENGE_CHANNEL,
  deadTokens,
  joinNoticeRecipients,
  pushMessage,
  receiptsDue,
  targetNoticeRecipients,
  type PushKind,
} from './domain/push.ts';
import * as ps from './push_store.ts';

/* Challenge push notifications through the Expo push API (R40, D79). A function only *collects* the
   notices inside its transaction; they are sent after it commits, so a join or a target that is
   rolled back never sends anything. Sending never fails the request, and a lost push is not sent
   again (D79). Logs carry only counts and error codes, never tokens or text. */

type Tx = TransactionSql;

/** One notification for one phone. */
export type PushOut = {
  userId: string;
  token: string;
  title: string;
  body: string;
  challengeId: string;
};

const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
/** Expo accepts at most 100 messages per send and 1000 IDs per receipts request. */
const SEND_CHUNK = 100;
const RECEIPT_CHUNK = 300;

async function noticesTo(tx: Tx, kind: PushKind, challengeId: string, userIds: string[]) {
  const targets = await ps.readPushTargets(tx, userIds);
  return targets.map((t): PushOut => ({
    userId: t.userId,
    token: t.token,
    challengeId,
    ...pushMessage(kind, t.language),
  }));
}

/** R40: a friend joined → one notice to the creator (unless muted). Call after the join is saved. */
export async function joinNotices(
  tx: Tx,
  challengeId: string,
  creatorId: string | null,
  joinerId: string,
): Promise<PushOut[]> {
  const members = await ps.readPushMembers(tx, challengeId);
  return noticesTo(
    tx,
    'friend_joined',
    challengeId,
    joinNoticeRecipients(members, creatorId, joinerId),
  );
}

/** R40: these challenges just reached their target → one notice to each joined member. */
export async function targetNotices(tx: Tx, challengeIds: readonly string[]): Promise<PushOut[]> {
  const out: PushOut[] = [];
  for (const id of challengeIds) {
    const members = await ps.readPushMembers(tx, id);
    out.push(...(await noticesTo(tx, 'target_reached', id, targetNoticeRecipients(members))));
  }
  return out;
}

/** Collects notices in a savepoint: if that fails, the action still succeeds, without a push. */
export async function noticesSafely(
  tx: Tx,
  collect: (sp: Tx) => Promise<PushOut[]>,
): Promise<PushOut[]> {
  try {
    return (await tx.savepoint((sp) => collect(sp))) as PushOut[];
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    console.error('push notices failed', typeof code === 'string' ? code : 'unknown');
    return [];
  }
}

/* ---------------------------------------------------------------------------------------------
   Talking to Expo. */

export type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  data: { kind: 'challenge'; challengeId: string };
  channelId: string;
};

const TicketSchema = z.union([
  z.object({ status: z.literal('ok'), id: z.string().min(1).max(128) }),
  z.object({
    status: z.literal('error'),
    details: z.object({ error: z.string().optional() }).optional(),
  }),
]);
export type ExpoTicket = z.infer<typeof TicketSchema>;
const SendReplySchema = z.object({ data: z.array(TicketSchema) });
const ReceiptsReplySchema = z.object({ data: z.record(z.string(), z.unknown()) });

/** The two Expo calls, passed in so tests use a fake (D55). */
export type PushSender = {
  /** One ticket per message, in the same order. */
  send(messages: readonly ExpoMessage[]): Promise<ExpoTicket[]>;
  receipts(ticketIds: readonly string[]): Promise<Record<string, unknown>>;
};

export function expoPushSender(fetchFn: typeof fetch = fetch, accessToken?: string): PushSender {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  // Only if "enhanced push security" is turned on for the Expo project (D79).
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const post = async (url: string, body: unknown): Promise<unknown> => {
    const res = await fetchFn(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`expo_http_${res.status}`);
    return await res.json();
  };
  return {
    send: async (messages) => {
      const reply = SendReplySchema.parse(await post(SEND_URL, messages));
      if (reply.data.length !== messages.length) throw new Error('expo_ticket_count');
      return reply.data;
    },
    receipts: async (ids) => ReceiptsReplySchema.parse(await post(RECEIPTS_URL, { ids })).data,
  };
}

export type Deliver = (pushes: readonly PushOut[]) => Promise<void>;

const errorCode = (e: unknown) => (e instanceof Error ? e.message.slice(0, 40) : 'unknown');

/**
 * Sends the notices, saves their tickets, deletes tokens Expo rejects as unregistered, then checks
 * the receipts of earlier tickets that are due (R40). Never throws.
 */
export function pushDeliverer(sql: Sql, sender: PushSender, now: () => Date): Deliver {
  return async (pushes) => {
    const at = now().toISOString();
    for (let i = 0; i < pushes.length; i += SEND_CHUNK) {
      const chunk = pushes.slice(i, i + SEND_CHUNK);
      try {
        const tickets = await sender.send(chunk.map(toMessage));
        const saved: ps.TicketRow[] = [];
        const dead: string[] = [];
        tickets.forEach((t, k) => {
          const p = chunk[k];
          if (!p) return;
          if (t.status === 'ok') saved.push({ ticketId: t.id, userId: p.userId, token: p.token });
          else if (t.details?.error === 'DeviceNotRegistered') dead.push(p.token);
        });
        await sql.begin(async (tx) => {
          await ps.saveTickets(tx, saved, at);
          await ps.deleteDeadTokens(tx, dead);
        });
      } catch (e) {
        console.error('push send failed', errorCode(e));
      }
    }
    await checkReceipts(sql, sender, at);
  };
}

/** R40: receipts of tickets older than 15 minutes; dead tokens are deleted, checked tickets too. */
export async function checkReceipts(sql: Sql, sender: PushSender, at: string): Promise<void> {
  const { checkBefore, forgetBefore } = receiptsDue(at);
  try {
    await sql.begin((tx) => ps.forgetTicketsBefore(tx, forgetBefore));
    const due = await sql.begin((tx) => ps.readDueTickets(tx, checkBefore, RECEIPT_CHUNK));
    if (due.length === 0) return;
    const receipts = await sender.receipts(due.map((t) => t.ticketId));
    const dead = deadTokens(due, receipts);
    // A ticket without a receipt yet stays for a later check (until the 24 hours are up).
    const checked = due.filter((t) => receipts[t.ticketId] !== undefined).map((t) => t.ticketId);
    await sql.begin(async (tx) => {
      await ps.deleteDeadTokens(tx, dead);
      await ps.deleteTickets(tx, checked);
    });
  } catch (e) {
    console.error('push receipts failed', errorCode(e));
  }
}

const toMessage = (p: PushOut): ExpoMessage => ({
  to: p.token,
  title: p.title,
  body: p.body,
  data: { kind: 'challenge', challengeId: p.challengeId },
  channelId: CHALLENGE_CHANNEL,
});

type EdgeRuntimeLike = { waitUntil?: (p: Promise<unknown>) => void };

/** Lets the reply go out first where Supabase allows it (EdgeRuntime.waitUntil); else waits. */
export async function afterReply(work: Promise<void>): Promise<void> {
  const runtime = (globalThis as { EdgeRuntime?: EdgeRuntimeLike }).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(work);
  else await work;
}
