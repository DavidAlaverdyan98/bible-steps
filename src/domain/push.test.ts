import { LANGUAGES } from './languages.ts';
import {
  CHALLENGE_CHANNEL,
  deadTokens,
  joinNoticeRecipients,
  pushMessage,
  receiptsDue,
  targetNoticeRecipients,
  type PushMember,
} from './push.ts';

const member = (userId: string, status: PushMember['status'], muted = false): PushMember => ({
  userId,
  status,
  muted,
});

describe('push recipients', () => {
  it('R40: a friend joining sends one notice, to the creator only', () => {
    const members = [member('a', 'joined'), member('b', 'joined'), member('c', 'joined')];
    expect(joinNoticeRecipients(members, 'a', 'c')).toEqual(['a']);
  });

  it('R40: no join notice when the creator muted challenge notifications', () => {
    const members = [member('a', 'joined', true), member('b', 'joined')];
    expect(joinNoticeRecipients(members, 'a', 'b')).toEqual([]);
  });

  it('R40: no join notice when the creator left, deleted the account, or is the joiner', () => {
    expect(joinNoticeRecipients([member('a', 'left'), member('b', 'joined')], 'a', 'b')).toEqual(
      [],
    );
    expect(joinNoticeRecipients([member('b', 'joined')], null, 'b')).toEqual([]);
    expect(joinNoticeRecipients([member('a', 'joined')], 'a', 'a')).toEqual([]);
  });

  it('R40: the target notice goes to every joined member who did not mute', () => {
    const members = [
      member('a', 'joined'),
      member('b', 'joined', true),
      member('c', 'invited'),
      member('d', 'left'),
      member('e', 'joined'),
    ];
    expect(targetNoticeRecipients(members)).toEqual(['a', 'e']);
  });

  it('R40: each person is listed once even if a row repeats', () => {
    expect(targetNoticeRecipients([member('a', 'joined'), member('a', 'joined')])).toEqual(['a']);
  });
});

describe('push channel', () => {
  it('R40: the Android channel ID the server sends to', () => {
    expect(CHALLENGE_CHANNEL).toBe('challenges');
  });
});

describe('push messages', () => {
  it('R40, D99: generic text in every app language, without usernames', () => {
    for (const language of LANGUAGES) {
      for (const kind of ['friend_joined', 'target_reached'] as const) {
        const m = pushMessage(kind, language);
        expect(m.title.length).toBeGreaterThan(0);
        expect(m.body.length).toBeGreaterThan(0);
        expect(m.body).not.toContain('@');
        expect(m.body).not.toContain('{{');
      }
    }
    expect(pushMessage('friend_joined', 'en')).not.toEqual(pushMessage('friend_joined', 'hy'));
    expect(pushMessage('friend_joined', 'ru').title).toMatch(/[А-яЁё]/);
  });
});

describe('push receipts', () => {
  it('R40: tokens Expo calls DeviceNotRegistered are dead; other errors are not', () => {
    const tickets = [
      { ticketId: 't1', token: 'ExponentPushToken[1]' },
      { ticketId: 't2', token: 'ExponentPushToken[2]' },
      { ticketId: 't3', token: 'ExponentPushToken[3]' },
    ];
    const receipts: Record<string, unknown> = {
      t1: { status: 'ok' },
      t2: { status: 'error', details: { error: 'DeviceNotRegistered' } },
      t3: { status: 'error', details: { error: 'MessageRateExceeded' } },
    };
    expect(deadTokens(tickets, receipts)).toEqual(['ExponentPushToken[2]']);
  });

  it('R40: odd or missing receipts never delete a token', () => {
    const tickets = [{ ticketId: 't1', token: 'x' }];
    expect(deadTokens(tickets, {})).toEqual([]);
    expect(deadTokens(tickets, { t1: null })).toEqual([]);
    expect(deadTokens(tickets, { t1: { status: 'error' } })).toEqual([]);
  });

  it('R40: receipts are checked after 15 minutes and given up after 24 hours', () => {
    const now = '2026-12-16T12:00:00.000Z';
    expect(receiptsDue(now)).toEqual({
      checkBefore: '2026-12-16T11:45:00.000Z',
      forgetBefore: '2026-12-15T12:00:00.000Z',
    });
  });
});
