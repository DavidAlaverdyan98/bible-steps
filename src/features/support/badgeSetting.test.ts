import type { Backend, Profile } from '@/api/backend';
import { err, ok } from '@/lib/result';

import { saveBadgeVisible } from './badgeSetting';

const profile = (show: boolean): Profile => ({
  dailyGoal: 10,
  uiLanguage: 'en',
  username: 'ani',
  avatarId: null,
  challengePushMuted: false,
  showSupporterBadge: show,
  usernameReset: false,
  consentLearningDataAt: '2027-01-01T00:00:00.000Z',
  termsVersion: '1',
  termsAcceptedAt: '2027-01-01T00:00:00.000Z',
  ageConfirmedAt: '2027-01-01T00:00:00.000Z',
});

function backend(
  replies: Awaited<ReturnType<Backend['updateProfile']>>[],
): Pick<Backend, 'updateProfile' | 'refreshSession'> & { sent: unknown[] } {
  const sent: unknown[] = [];
  return {
    sent,
    updateProfile: (update) => {
      sent.push(update);
      return Promise.resolve(replies.shift() ?? err({ kind: 'offline' }));
    },
    refreshSession: () => Promise.resolve(ok(true as const)),
  };
}

describe('badge setting (D92)', () => {
  test('D92: the setting is saved through update-profile and nothing else is sent', async () => {
    const b = backend([ok(profile(true))]);
    expect(await saveBadgeVisible(b, true)).toBe(true);
    expect(b.sent).toEqual([{ showSupporterBadge: true }]);
  });

  test('D92: offline or refused, the switch goes back', async () => {
    expect(await saveBadgeVisible(backend([err({ kind: 'offline' })]), true)).toBe(false);
    expect(await saveBadgeVisible(backend([err({ kind: 'server', status: 400 })]), true)).toBe(
      false,
    );
    expect(await saveBadgeVisible(null, true)).toBe(false);
  });

  test('D92: an older server that ignores the setting counts as not saved', async () => {
    expect(await saveBadgeVisible(backend([ok(profile(false))]), true)).toBe(false);
  });

  test('D92: after a 401 it signs in again once and retries', async () => {
    const b = backend([err({ kind: 'unauthorized' }), ok(profile(false))]);
    expect(await saveBadgeVisible(b, false)).toBe(true);
    expect(b.sent).toHaveLength(2);
  });
});
