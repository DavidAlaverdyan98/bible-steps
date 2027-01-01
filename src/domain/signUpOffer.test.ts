import { LATE_WINDOW_HOURS, SIGNUP_REMINDER_DAYS } from './config.ts';
import { startsSignUpReminder, savedLessonsNoteNeeded, signUpReminderDue } from './signUpOffer.ts';

const NOW = '2027-01-20T12:00:00.000Z';
const hoursAgo = (h: number) => new Date(Date.parse(NOW) - h * 3_600_000).toISOString();
const DAY = 24;

const signedOut = { accountsOn: true, signedIn: false, finishedLessons: 1 };

describe('startsSignUpReminder', () => {
  it('D106: the first finished lesson without an account starts the weekly reminder (S11 no longer opens)', () => {
    expect(startsSignUpReminder({ ...signedOut, askedAt: null })).toBe(true);
    expect(startsSignUpReminder({ ...signedOut, finishedLessons: 4, askedAt: null })).toBe(true);
  });

  it('D104, D106: once started (or after "Not now"), a later lesson never restarts it', () => {
    expect(startsSignUpReminder({ ...signedOut, askedAt: hoursAgo(1) })).toBe(false);
    expect(startsSignUpReminder({ ...signedOut, finishedLessons: 9, askedAt: hoursAgo(30 * DAY) })).toBe(false);
  });

  it('R25, D106: never before a lesson is finished, when signed in, or without accounts (D44)', () => {
    expect(startsSignUpReminder({ ...signedOut, finishedLessons: 0, askedAt: null })).toBe(false);
    expect(startsSignUpReminder({ ...signedOut, signedIn: true, askedAt: null })).toBe(false);
    expect(startsSignUpReminder({ ...signedOut, accountsOn: false, askedAt: null })).toBe(false);
  });
});

describe('signUpReminderDue', () => {
  it('D104: the Home reminder comes back 7 days after "Not now", not sooner', () => {
    expect(SIGNUP_REMINDER_DAYS).toBe(7);
    expect(signUpReminderDue({ ...signedOut, askedAt: hoursAgo(7 * DAY), now: NOW })).toBe(true);
    expect(signUpReminderDue({ ...signedOut, askedAt: hoursAgo(7 * DAY - 1), now: NOW })).toBe(false);
    expect(signUpReminderDue({ ...signedOut, askedAt: hoursAgo(1), now: NOW })).toBe(false);
  });

  it('D104: never before S11 was offered once, when signed in, or without accounts', () => {
    expect(signUpReminderDue({ ...signedOut, askedAt: null, now: NOW })).toBe(false);
    const old = hoursAgo(30 * DAY);
    expect(signUpReminderDue({ ...signedOut, signedIn: true, askedAt: old, now: NOW })).toBe(false);
    expect(signUpReminderDue({ ...signedOut, accountsOn: false, askedAt: old, now: NOW })).toBe(false);
    expect(signUpReminderDue({ ...signedOut, finishedLessons: 0, askedAt: old, now: NOW })).toBe(false);
  });

  it('D104: an unreadable time never shows the reminder', () => {
    expect(signUpReminderDue({ ...signedOut, askedAt: 'nonsense', now: NOW })).toBe(false);
  });
});

describe('savedLessonsNoteNeeded', () => {
  const unsent = (h: number) => ({ sync: 'local' as const, finishedAt: hoursAgo(h) });

  it('D104: an existing account with saved lessons older than 48 hours gets the note first', () => {
    const results = [unsent(LATE_WINDOW_HOURS + 1), unsent(2)];
    expect(savedLessonsNoteNeeded({ existingAccount: true, results, now: NOW })).toBe(true);
  });

  it('D104: no note for a new account: everything it gets counts in full', () => {
    const results = [unsent(10 * DAY)];
    expect(savedLessonsNoteNeeded({ existingAccount: false, results, now: NOW })).toBe(false);
  });

  it('D104: no note when every saved lesson is recent, or none is waiting', () => {
    expect(
      savedLessonsNoteNeeded({ existingAccount: true, results: [unsent(LATE_WINDOW_HOURS - 1)], now: NOW }),
    ).toBe(false);
    const sent = [{ sync: 'accepted' as const, finishedAt: hoursAgo(10 * DAY) }];
    expect(savedLessonsNoteNeeded({ existingAccount: true, results: sent, now: NOW })).toBe(false);
  });
});
