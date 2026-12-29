// GENERATED – do not edit. Copied from src/domain/push.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Challenge push notifications (R40, D79): who gets which notice, its words, and which tokens the
   Expo receipts mark as dead. Pure: the Edge Functions send; the phone only shows them. */

import type { Lang } from './languages.ts';

export type PushKind = 'friend_joined' | 'target_reached';

export type PushMember = {
  userId: string;
  status: 'invited' | 'joined' | 'left';
  /** Me → Notifications: challenge notifications off. */
  muted: boolean;
};

/** The Android channel for challenge notifications: the app creates it, the server sends to it. */
export const CHALLENGE_CHANNEL = 'challenges';

/** Expo checks receipts after about 15 minutes and keeps them for 24 hours. */
export const RECEIPT_DELAY_MINUTES = 15;
export const RECEIPT_KEEP_HOURS = 24;

const MS_PER_MINUTE = 60_000;

/**
 * R40, D79: a friend joined → one notice to the creator, if still in the challenge and not muted.
 * Nobody hears about their own join.
 */
export function joinNoticeRecipients(
  members: readonly PushMember[],
  creatorId: string | null,
  joinerId: string,
): string[] {
  if (creatorId === null || creatorId === joinerId) return [];
  const creator = members.find((m) => m.userId === creatorId);
  return creator && creator.status === 'joined' && !creator.muted ? [creatorId] : [];
}

/** R40, D79: the group reached its target → one notice to each joined member who didn't mute. */
export function targetNoticeRecipients(members: readonly PushMember[]): string[] {
  const ids = members.filter((m) => m.status === 'joined' && !m.muted).map((m) => m.userId);
  return [...new Set(ids)];
}

type Message = { title: string; body: string };

/* D79: generic words, never a username: the text passes through Expo and Google. The Armenian lines
   and Russian lines are listed for review in docs/progress/hy-review.md and ru-review.md. */
const MESSAGES: Record<Lang, Record<PushKind, Message>> = {
  en: {
    friend_joined: {
      title: 'Your challenge is growing',
      body: 'A friend joined your challenge. Learn together this week!',
    },
    target_reached: {
      title: 'You did it together!',
      body: 'Your group reached this week’s target. Thank you for learning together.',
    },
  },
  hy: {
    friend_joined: {
      title: 'Ձեր մարտահրավերը մեծանում է',
      body: 'Ընկերներից մեկը միացավ Ձեր մարտահրավերին։ Սովորե՛ք միասին այս շաբաթ։',
    },
    target_reached: {
      title: 'Միասին հաջողվեց',
      body: 'Ձեր խումբը հասավ այս շաբաթվա նպատակին։ Շնորհակալություն միասին սովորելու համար։',
    },
  },
  ru: {
    friend_joined: {
      title: 'Ваш челлендж растёт',
      body: 'К вашему челленджу присоединился друг. Учитесь вместе на этой неделе!',
    },
    target_reached: {
      title: 'Вместе у вас получилось!',
      body: 'Ваша группа достигла цели этой недели. Спасибо, что учитесь вместе.',
    },
  },
};

export function pushMessage(kind: PushKind, language: Lang): Message {
  return MESSAGES[language][kind];
}

export type Ticket = { ticketId: string; token: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** R40: the tokens whose receipt says the app is gone from that phone (`DeviceNotRegistered`). */
export function deadTokens(
  tickets: readonly Ticket[],
  receipts: Readonly<Record<string, unknown>>,
): string[] {
  const dead = new Set<string>();
  for (const t of tickets) {
    const r = receipts[t.ticketId];
    if (!isRecord(r) || r.status !== 'error' || !isRecord(r.details)) continue;
    if (r.details.error === 'DeviceNotRegistered') dead.add(t.token);
  }
  return [...dead];
}

/** Tickets sent before `checkBefore` are ready to check; before `forgetBefore` they are dropped. */
export function receiptsDue(now: string): { checkBefore: string; forgetBefore: string } {
  const t = Date.parse(now);
  return {
    checkBefore: new Date(t - RECEIPT_DELAY_MINUTES * MS_PER_MINUTE).toISOString(),
    forgetBefore: new Date(t - RECEIPT_KEEP_HOURS * 60 * MS_PER_MINUTE).toISOString(),
  };
}
