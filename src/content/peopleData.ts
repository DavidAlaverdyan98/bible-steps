import { log } from '@/lib/log';

import raw from '../../content/people.json';
import { PeopleFileSchema, type Person } from './people';

/* People of the Bible as this app ships it (D98): content/people.json, checked by
   validate:content. Unknown lessons are left to the callers (the loader decides what a build
   shows, R23). */

const parsed = PeopleFileSchema.safeParse(raw);
if (!parsed.success) log.warn('content/people.json failed its check; no people shown (D98)');

/** Every person, in `order`. Empty if the file fails its check. */
export const PEOPLE: readonly Person[] = parsed.success
  ? [...parsed.data.people].sort((a, b) => a.order - b.order)
  : [];

