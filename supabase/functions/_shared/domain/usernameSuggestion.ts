// GENERATED – do not edit. Copied from src/domain/usernameSuggestion.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { USERNAME_MAX_LENGTH } from './config.ts';
import { checkUsername, type UsernameLists } from './username.ts';
import type { Random } from './shuffle.ts';

// D19, D74: shortening a name can expose a dot at the end.
function shorten(name: string, limit: number): string {
  return name.slice(0, limit).replace(/\.$/, '');
}

/** R37: a suffix can't make a filtered word safe. Check the complete alternative too. */
export function numberedUsername(name: string, lists: UsernameLists, random: Random): string {
  const start = Math.floor(random() * 900);
  const stem = shorten(name, USERNAME_MAX_LENGTH - 3);
  for (const base of [stem || 'learner', 'learner']) {
    for (let offset = 0; offset < 3; offset++) {
      const candidate = base + String(100 + ((start + offset) % 900));
      if (candidate !== name && checkUsername(candidate, lists).ok) return candidate;
    }
  }
  return '';
}

/** S18: offer a draft only. Missing sign-in email leaves the field empty. */
export function suggestUsername(
  email: string | null,
  lists: UsernameLists,
  random: Random,
): string {
  if (!email || !email.includes('@')) return '';
  const local = email
    .slice(0, email.indexOf('@'))
    .replace(/[^A-Za-z0-9_.]/g, '')
    .replace(/\.+/g, '.')
    .replace(/^\./, '');
  const name = shorten(local, USERNAME_MAX_LENGTH);
  return checkUsername(name, lists).ok ? name : numberedUsername(name, lists, random);
}
