// GENERATED – do not edit. Copied from src/domain/timeZone.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { TIME_ZONE_CHANGE_MIN_HOURS } from './config.ts';
import { localDateFor, type LocalDate } from './time.ts';

/* What the server does with the time zone the phone reports on each sync (R13, R32, D3, D50). */

export type TimeZoneDecision =
  | { kind: 'keep'; timeZone: string | null; reason: 'same' | 'too_soon' | 'invalid' }
  | {
      kind: 'change';
      timeZone: string;
      from: string | null;
      /** Today in the new zone; null for the first zone saved (D50). */
      protectedDate: LocalDate | null;
    };

const MS_PER_HOUR = 3_600_000;

/**
 * `saved` and `lastChangedAt` come from the profile; `reported` from the phone; `now` is the
 * server's time. A new zone is saved only if the last change was more than 24 hours ago.
 */
export function applyTimeZoneReport(
  saved: string | null,
  lastChangedAt: string | null,
  reported: string,
  now: string,
): TimeZoneDecision {
  const todayThere = localDateFor(now, reported);
  if (todayThere === null) return { kind: 'keep', timeZone: saved, reason: 'invalid' };
  if (saved === null)
    return { kind: 'change', timeZone: reported, from: null, protectedDate: null };
  if (reported === saved) return { kind: 'keep', timeZone: saved, reason: 'same' };

  // An unreadable last change time counts as none, so the zone can't get stuck.
  const last = lastChangedAt === null ? NaN : Date.parse(lastChangedAt);
  if (!Number.isNaN(last)) {
    const hours = (Date.parse(now) - last) / MS_PER_HOUR;
    if (!(hours > TIME_ZONE_CHANGE_MIN_HOURS)) {
      return { kind: 'keep', timeZone: saved, reason: 'too_soon' };
    }
  }
  return { kind: 'change', timeZone: reported, from: saved, protectedDate: todayThere };
}
