// GENERATED – do not edit. Copied from src/domain/username.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from './config.ts';
import { err, ok, type Result } from './result.ts';

/* Usernames (R37, D19, D74): 3–20 ASCII characters from a–z A–Z 0–9 _ ., no leading, trailing or
   consecutive dots, checked against offensive and reserved word lists in English, Armenian and
   Russian (including Latin spellings). Pure: callers pass the word lists from src/domain/data/. */

export type UsernameReason = 'length' | 'characters' | 'dots' | 'offensive' | 'reserved';

export type WordGroups = Readonly<Record<string, readonly string[]>>;

export type UsernameLists = {
  offensive: readonly string[] | WordGroups;
  reserved: readonly string[] | WordGroups;
};

const ALLOWED_CHARS = /^[A-Za-z0-9_.]+$/;
const SUBSTRING_MIN_LENGTH = 4;

function flattenWords(source: readonly string[] | WordGroups): string[] {
  const raw = Array.isArray(source) ? source : Object.values(source).flat();
  const out: string[] = [];
  for (const entry of raw) {
    const clean = entry.toLowerCase().replace(/[._\s-]+/g, '');
    if (clean.length > 0) out.push(clean);
  }
  return out;
}

function deLeet(s: string, oneAs: 'i' | 'l'): string {
  return s
    .replace(/0/g, 'o')
    .replace(/1/g, oneAs)
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't');
}

function stripEdgeDigits(s: string): string {
  return s.replace(/^\d+|\d+$/g, '');
}

function squeeze(s: string): string {
  return s.replace(/(.)\1+/g, '$1');
}

type Normalized = {
  compact: string;
  compactBare: string;
  leetI: string;
  leetL: string;
  squeezed: string;
  exactSet: Set<string>;
};

function normalize(name: string): Normalized {
  const lower = name.toLowerCase();
  const compact = lower.replace(/[._]/g, '');
  const compactBare = stripEdgeDigits(compact);
  const leetI = deLeet(compact, 'i');
  const leetL = deLeet(compact, 'l');
  const tokens = lower.split(/[._]+/).filter((t) => t.length > 0);
  const exactSet = new Set<string>();
  for (const candidate of [
    compact,
    compactBare,
    leetI,
    leetL,
    stripEdgeDigits(leetI),
    stripEdgeDigits(leetL),
  ]) {
    if (candidate.length > 0) exactSet.add(candidate);
  }
  for (const token of tokens) {
    exactSet.add(token);
    const bare = stripEdgeDigits(token);
    if (bare.length > 0) exactSet.add(bare);
    exactSet.add(deLeet(token, 'i'));
    exactSet.add(deLeet(token, 'l'));
  }
  return { compact, compactBare, leetI, leetL, squeezed: squeeze(compact), exactSet };
}

function matchesOffensive(norm: Normalized, words: readonly string[]): boolean {
  for (const w of words) {
    if (norm.exactSet.has(w)) return true;
    if (w.length >= SUBSTRING_MIN_LENGTH) {
      if (norm.compact.includes(w) || norm.leetI.includes(w) || norm.leetL.includes(w)) {
        return true;
      }
      const sq = squeeze(w);
      if (sq.length >= SUBSTRING_MIN_LENGTH && norm.squeezed.includes(sq)) return true;
    }
  }
  return false;
}

function matchesReserved(norm: Normalized, words: readonly string[]): boolean {
  for (const w of words) {
    if (norm.exactSet.has(w)) return true;
  }
  return false;
}

/**
 * R37, D19, D74: checks a username's length, characters, dots, and offensive/reserved lists.
 * Returns the original name (preserving typed case) when valid.
 */
export function checkUsername(name: string, lists: UsernameLists): Result<string, UsernameReason> {
  if (name.length < USERNAME_MIN_LENGTH || name.length > USERNAME_MAX_LENGTH) {
    return err('length');
  }
  if (!ALLOWED_CHARS.test(name)) {
    return err('characters');
  }
  if (name.startsWith('.') || name.endsWith('.') || name.includes('..')) {
    return err('dots');
  }
  const norm = normalize(name);
  if (matchesOffensive(norm, flattenWords(lists.offensive))) {
    return err('offensive');
  }
  if (matchesReserved(norm, flattenWords(lists.reserved))) {
    return err('reserved');
  }
  return ok(name);
}

/**
 * R37, D80: both lists as `checkUsername` reads them (lower case, no separators), each unique and
 * sorted. The database's copy for `admin.rename_username` is generated from this, so the app, the
 * Edge Functions and the SQL editor refuse the same words.
 */
export function usernameWords(lists: UsernameLists): { offensive: string[]; reserved: string[] } {
  const unique = (source: readonly string[] | WordGroups) =>
    [...new Set(flattenWords(source))].sort();
  return { offensive: unique(lists.offensive), reserved: unique(lists.reserved) };
}
