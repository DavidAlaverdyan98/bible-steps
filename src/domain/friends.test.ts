import {
  FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS,
  FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS,
  INVITE_EXPIRY_DAYS,
  INVITE_MAX_USES,
  MAX_FRIEND_REQUESTS_PER_HOUR,
  REPORT_NOTE_MAX_LENGTH,
} from './config.ts';
import {
  canonicalPair,
  cooldownActive,
  inviteExpiry,
  isInviteUsable,
  isRateLimited,
  normalizeReportNote,
} from './friends.ts';

describe('canonicalPair', () => {
  it('D75: orders two distinct IDs as [userA, userB] with userA < userB (case-insensitive)', () => {
    expect(canonicalPair('2222', '1111')).toEqual({ ok: true, value: ['1111', '2222'] });
    expect(canonicalPair('1111', '2222')).toEqual({ ok: true, value: ['1111', '2222'] });
    // Uppercase hex ('B') must not sort ahead of lowercase hex ('a').
    expect(canonicalPair('a111', 'B222')).toEqual({ ok: true, value: ['a111', 'b222'] });
  });

  it('R34: refuses pairing a user with themselves regardless of letter case', () => {
    expect(canonicalPair('1111', '1111')).toEqual({ ok: false, error: 'self' });
    expect(canonicalPair('a111', 'A111')).toEqual({ ok: false, error: 'self' });
  });
});

describe('inviteExpiry and isInviteUsable', () => {
  const now = '2026-12-15T12:00:00.000Z';

  it('D20: invite expiry is 7 days from creation', () => {
    expect(inviteExpiry(now)).toBe('2026-12-22T12:00:00.000Z');
    expect(INVITE_EXPIRY_DAYS).toBe(7);
    expect(INVITE_MAX_USES).toBe(5);
  });

  it('D20: accepts an active invite before expiry and below maxUses', () => {
    expect(
      isInviteUsable(
        { expiresAt: '2026-12-22T12:00:00.000Z', uses: 4, maxUses: 5, revokedAt: null },
        now,
      ),
    ).toBe(true);
  });

  it('D20: rejects revoked, expired, or exhausted invites', () => {
    expect(
      isInviteUsable(
        {
          expiresAt: '2026-12-22T12:00:00.000Z',
          uses: 0,
          maxUses: 5,
          revokedAt: '2026-12-15T11:00:00.000Z',
        },
        now,
      ),
    ).toBe(false);
    expect(
      isInviteUsable({ expiresAt: now, uses: 0, maxUses: 5, revokedAt: null }, now),
    ).toBe(false);
    expect(
      isInviteUsable(
        { expiresAt: '2026-12-22T12:00:00.000Z', uses: 5, maxUses: 5, revokedAt: null },
        now,
      ),
    ).toBe(false);
  });
});

describe('isRateLimited and cooldownActive', () => {
  const now = '2026-12-15T12:00:00.000Z';

  it('D76: enforces hourly rate limit strictly inside the sliding window', () => {
    const inside = Array.from({ length: MAX_FRIEND_REQUESTS_PER_HOUR }, (_, i) =>
      new Date(Date.parse(now) - (i + 1) * 60_000).toISOString(),
    );
    expect(isRateLimited(inside, now, 1, MAX_FRIEND_REQUESTS_PER_HOUR)).toBe(true);
    expect(isRateLimited(inside.slice(0, 19), now, 1, MAX_FRIEND_REQUESTS_PER_HOUR)).toBe(false);

    // An event exactly 1 hour ago has left the window.
    const expired = [...inside.slice(0, 19), '2026-12-15T11:00:00.000Z'];
    expect(isRateLimited(expired, now, 1, MAX_FRIEND_REQUESTS_PER_HOUR)).toBe(false);
  });

  it('D76: enforces 7-day cooldown after decline and 24-hour cooldown after cancel', () => {
    expect(cooldownActive(null, now, FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS * 24)).toBe(false);
    // 6 days 23 hours ago -> still blocked
    expect(
      cooldownActive(
        '2026-12-08T13:00:00.000Z',
        now,
        FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS * 24,
      ),
    ).toBe(true);
    // Exactly 7 days ago -> allowed
    expect(
      cooldownActive(
        '2026-12-08T12:00:00.000Z',
        now,
        FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS * 24,
      ),
    ).toBe(false);
    // 23 hours ago -> cancel cooldown active
    expect(
      cooldownActive('2026-12-14T13:00:00.000Z', now, FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS),
    ).toBe(true);
    // Exactly 24 hours ago -> cancel cooldown expired
    expect(
      cooldownActive('2026-12-14T12:00:00.000Z', now, FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS),
    ).toBe(false);
  });
});

describe('normalizeReportNote', () => {
  it('R36: trims notes, turns blank notes into null, and refuses notes over 200 chars', () => {
    expect(normalizeReportNote(undefined)).toEqual({ ok: true, value: null });
    expect(normalizeReportNote(null)).toEqual({ ok: true, value: null });
    expect(normalizeReportNote('   ')).toEqual({ ok: true, value: null });
    expect(normalizeReportNote('  rude name  ')).toEqual({ ok: true, value: 'rude name' });
    expect(normalizeReportNote('a'.repeat(REPORT_NOTE_MAX_LENGTH))).toEqual({
      ok: true,
      value: 'a'.repeat(REPORT_NOTE_MAX_LENGTH),
    });
    expect(normalizeReportNote('a'.repeat(REPORT_NOTE_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: 'too_long',
    });
  });
});
