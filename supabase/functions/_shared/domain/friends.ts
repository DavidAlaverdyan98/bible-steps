// GENERATED – do not edit. Copied from src/domain/friends.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { INVITE_EXPIRY_DAYS, REPORT_NOTE_MAX_LENGTH } from './config.ts';
import { err, ok, type Result } from './result.ts';

/* Pure rules for friendships, invites, moderation notes and rate-limit windows
   (R34, R36, D20, D75, D76). */

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/** D75: orders two distinct user IDs so each pair has one canonical key (userA < userB). */
export function canonicalPair(a: string, b: string): Result<[string, string], 'self'> {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  if (la === lb) return err('self');
  return la < lb ? ok([la, lb]) : ok([lb, la]);
}

/** D20: invite expiry timestamp (7 × 24 hours from creation). */
export function inviteExpiry(createdAt: string, days = INVITE_EXPIRY_DAYS): string {
  return new Date(Date.parse(createdAt) + days * MS_PER_DAY).toISOString();
}

export type InviteState = {
  expiresAt: string;
  uses: number;
  maxUses: number;
  revokedAt: string | null;
};

/** D20: an invite is usable only when not revoked, strictly before expiresAt, and uses < maxUses. */
export function isInviteUsable(invite: InviteState, now: string): boolean {
  if (invite.revokedAt !== null) return false;
  if (invite.uses >= invite.maxUses) return false;
  return Date.parse(now) < Date.parse(invite.expiresAt);
}

/** D76: true when at least `maxCount` events occurred strictly inside the past `windowHours`. */
export function isRateLimited(
  eventTimestamps: readonly string[],
  now: string,
  windowHours: number,
  maxCount: number,
): boolean {
  const cutoff = Date.parse(now) - windowHours * MS_PER_HOUR;
  let count = 0;
  for (const ts of eventTimestamps) {
    if (Date.parse(ts) > cutoff) count += 1;
  }
  return count >= maxCount;
}

/** D76: true when the most recent event occurred strictly inside the past `cooldownHours`. */
export function cooldownActive(
  lastEventAt: string | null,
  now: string,
  cooldownHours: number,
): boolean {
  if (lastEventAt === null) return false;
  return Date.parse(lastEventAt) > Date.parse(now) - cooldownHours * MS_PER_HOUR;
}

/** R36: trims an optional report note; blank becomes null; over 200 chars is refused. */
export function normalizeReportNote(note: string | null | undefined): Result<string | null, 'too_long'> {
  if (note === undefined || note === null) return ok(null);
  const trimmed = note.trim();
  if (trimmed.length === 0) return ok(null);
  if (trimmed.length > REPORT_NOTE_MAX_LENGTH) return err('too_long');
  return ok(trimmed);
}
