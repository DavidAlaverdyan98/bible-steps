// GENERATED – do not edit. Copied from src/domain/config.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Every tunable number of the business rules, in one place (R33). */

/** Daily goal choices in minutes (R7, S03). */
export const GOAL_OPTIONS = [5, 10, 15, 20] as const;
export type GoalMinutes = (typeof GOAL_OPTIONS)[number];
export const DEFAULT_GOAL: GoalMinutes = 10;

/** D26: a wrong exercise comes back at the end of the lesson at most this many times. */
export const MAX_REPEATS = 2;

/** D98: People of the Bible, the course shown only through its folder; one level per person. */
export const PEOPLE_COURSE_ID = 'bible-people';

/** D38: the "Three in a row!" banner. */
export const RIGHT_IN_A_ROW_BANNER = 3;

/* Protected dates (R13, D3, D50). There are no grace days (D71). */

/** D3, D50: at most one protected date per this many days. */
export const PROTECTED_DATE_EVERY_DAYS = 7;
/** R32, D3: the saved time zone changes at most once in this many hours. */
export const TIME_ZONE_CHANGE_MIN_HOURS = 24;

/* The server's checks on a result (R30, R31, D8, D10, D12). Starting values, to tune with beta
   data (R33). */

/** R30, D10: a lesson takes at least this many seconds per distinct exercise. */
export const LESSON_SECONDS_PER_EXERCISE = 5;
/** D10: a Practice session takes at least this many seconds per item. */
export const PRACTICE_SECONDS_PER_ITEM = 5;
/** R30, D10: at most this many accepted lessons in the hour before a result. */
export const MAX_LESSONS_PER_HOUR = 10;
/** D10: at most this many accepted Practice sessions in the hour before a result. */
export const MAX_PRACTICE_PER_HOUR = 10;
/** D10: a finish time more than this many minutes ahead of the server's clock is rejected. */
export const FUTURE_CLOCK_TOLERANCE_MINUTES = 5;
/** R31, D12: results older than this many hours add progress but no minutes. */
export const LATE_WINDOW_HOURS = 48;
/** D101: a result the server couldn't read is tried again this many hours after it was held… */
export const HELD_FIRST_RETRY_HOURS = 6;
/** D101: …then once every this many hours, and at once after an app update. */
export const HELD_RETRY_HOURS = 24;
/** D101: at most this many calls to find the results an old server refuses in one upload. */
export const SPLIT_CALL_LIMIT = 12;
/** D8: Practice items answered per minute counted. */
export const PRACTICE_ITEMS_PER_MINUTE = 3;
/** D8: the largest Practice session the app makes; a bigger one is flagged `too_long`. */
export const PRACTICE_MAX_ITEMS = 30;

/** D22: the minimum age to make an account, until the legal check (O7) sets the real one. */
export const MIN_ACCOUNT_AGE = 16;
/** D57: the version of the terms people accept at sign-up; a new one asks again. */
export const TERMS_VERSION = '2026-12-09';
/** D60: synced results kept on the phone, in days; the server keeps them all. */
export const KEEP_SYNCED_DAYS = 60;
/** D104: after "Not now", the Home reminder to save progress comes back after this many days. */
export const SIGNUP_REMINDER_DAYS = 7;
/** D104: results from before an account count in full only while it is at most this many days old… */
export const BEFORE_ACCOUNT_DAYS = 7;
/** D104: …and only if they are at most this many days old when they arrive. */
export const BEFORE_ACCOUNT_MAX_AGE_DAYS = 365;

/* Review and Practice (R16–R20, D8, D15). */

/** R18: days until an item at level 1, 2, 3, 4 or 5 comes due again. */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;
/** R17: the highest strength level. */
export const REVIEW_MAX_LEVEL = 5;
/** D8: the smallest Practice session (also the size once the goal is met). */
export const PRACTICE_MIN_ITEMS = 6;

/* Reminders (R21, D66). */

/** R21: the default reminder time, local wall clock. */
export const DEFAULT_REMINDER_TIME = '19:00';
/** D66: reminders are scheduled this many days ahead, and again each time the app opens. */
export const REMINDER_DAYS_AHEAD = 7;
/** D66: the time chooser offers times in steps of this many minutes… */
export const REMINDER_STEP_MINUTES = 30;
/** D66: …from this time… */
export const REMINDER_EARLIEST = '06:00';
/** D66: …to this time. */
export const REMINDER_LATEST = '22:30';

/* Usernames (R37, D19, D74). */

/** D19: shortest valid username. */
export const USERNAME_MIN_LENGTH = 3;
/** D19: longest valid username. */
export const USERNAME_MAX_LENGTH = 20;

/* Friends, invites and moderation (R34, R36, D20, D75, D76). */

/** D20: invite links expire after this many days. */
export const INVITE_EXPIRY_DAYS = 7;
/** D20: maximum number of requests an invite link can create. */
export const INVITE_MAX_USES = 5;
/** D76: maximum friend requests (send + invite open) per hour per user. */
export const MAX_FRIEND_REQUESTS_PER_HOUR = 20;
/** D76: maximum username searches (search + invite preview) per hour per user. */
export const MAX_FRIEND_SEARCHES_PER_HOUR = 20;
/** D76: maximum invite links created per hour per user. */
export const MAX_INVITES_CREATED_PER_HOUR = 10;
/** D76: maximum block actions per hour per user. */
export const MAX_BLOCKS_PER_HOUR = 30;
/** D76: maximum reports filed per hour per user. */
export const MAX_REPORTS_PER_HOUR = 10;
/** D76: after B declines A's request, A cannot request B again for this many days. */
export const FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS = 7;
/** D76: after A cancels their own request to B, A cannot request B again for this many hours. */
export const FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS = 24;
/** R36: maximum length of an optional report note. */
export const REPORT_NOTE_MAX_LENGTH = 200;
/** R36: allowed report reasons. */
export const REPORT_REASONS = ['offensive_username', 'spam', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/* Weekly group challenges (R38, R39, D21, D78). */

/** R38, D21: a challenge lasts exactly this many days of 24 hours from its creation. */
export const CHALLENGE_DAYS = 7;
/** R38, D21: the fewest people in a challenge, the creator included. */
export const CHALLENGE_MIN_MEMBERS = 2;
/** R38, D21: the most people in a challenge (joined + invited), the creator included. */
export const CHALLENGE_MAX_MEMBERS = 5;
/** D21: a person can be in at most this many active challenges. */
export const MAX_ACTIVE_CHALLENGES = 3;
/** S24, D78: the targets the creator can pick. */
export const CHALLENGE_TARGETS = [10, 20, 30, 50] as const;
export type ChallengeTarget = (typeof CHALLENGE_TARGETS)[number];
/** D78 (O14): a Practice session needs at least this many items to earn a challenge point. */
export const CHALLENGE_PRACTICE_MIN_ITEMS = PRACTICE_MIN_ITEMS;
/** D78: at most this many challenge creates and invites per hour per user. */
export const MAX_CHALLENGE_ACTIONS_PER_HOUR = 10;
/** D78: an ended challenge stays in the summaries for this many days. */
export const CHALLENGE_SHOW_ENDED_DAYS = 7;

/* Email sign-in (D105). */

/** D105: the shortest password, in characters. */
export const PASSWORD_MIN_CHARS = 8;
/** D105: the longest password, in UTF-8 bytes (Supabase Auth's limit; an Armenian or Russian letter takes 2). */
export const PASSWORD_MAX_BYTES = 72;
/** D105: the digits in an email code. */
export const EMAIL_CODE_LENGTH = 6;
/** D105: how long an email code works (Supabase Auth: OTP expiry 900 s). */
export const EMAIL_CODE_MINUTES = 15;
/** D105: the wait before another code can be sent (Supabase Auth: max frequency 60 s). */
export const EMAIL_CODE_RESEND_SECONDS = 60;
/** D105: the longest email address (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254;
