import { accountDeps, challengesApi } from '@/features/account/appAccount';
import { appPushDeps } from '@/features/push/appPush';
import { offerChallengePush } from '@/features/push/pushFlow';

import type { ChallengesDeps } from './challengesFlow';

/* The real challenges dependencies: the Supabase challenges API on the app's session. */

let deps: ChallengesDeps | null | undefined;

/** One stable object (screens use it in effects); null when this build has no accounts. */
export function appChallengesDeps(): ChallengesDeps | null {
  if (deps === undefined) {
    const account = accountDeps();
    const api = challengesApi();
    deps =
      account && api
        ? {
            api,
            refresh: () => account.backend.refreshSession(),
            // R40: the first challenge asks for notifications (D79).
            onJoined: () => {
              const push = appPushDeps();
              if (push) void offerChallengePush(push);
            },
          }
        : null;
  }
  return deps;
}
