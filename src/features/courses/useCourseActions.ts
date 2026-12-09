import { now } from '@/lib/clock';
import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';

import { accountDeps } from '../account/appAccount';
import { changeCourse } from './courseFlow';

/** Add and remove for screens: the phone changes at once; signed in, the server is told (R5). */
export function useCourseActions() {
  const stores = { account: useAccount, settings: useSettings };
  const run = (courseId: string, action: 'add' | 'remove') =>
    void changeCourse(stores, accountDeps(), courseId, action, now().toISOString());
  return {
    add: (courseId: string) => run(courseId, 'add'),
    remove: (courseId: string) => run(courseId, 'remove'),
  };
}
