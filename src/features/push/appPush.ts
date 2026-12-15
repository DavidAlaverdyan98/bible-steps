import { accountDeps } from '@/features/account/appAccount';
import {
  askNotificationPermission,
  expoPushToken,
  notificationPermission,
} from '@/lib/notifications';

import { refreshPushToken, type PushDeps } from './pushFlow';

/* The real push dependencies: the app's account store and Supabase backend, and the phone's
   notifications (R40, D79). Null when this build has no accounts. */

let deps: PushDeps | null | undefined;

export function appPushDeps(): PushDeps | null {
  if (deps === undefined) {
    const account = accountDeps();
    deps = account
      ? {
          backend: account.backend,
          account: account.stores.account,
          port: {
            permission: notificationPermission,
            ask: askNotificationPermission,
            token: expoPushToken,
          },
          now: () => new Date(),
        }
      : null;
  }
  return deps;
}

/**
 * D79: after every sign-in (consent given), a token an offline sign-out left behind is forgotten
 * and this account's token saved if it was offered before. Returns the unsubscribe function.
 */
export function followSignInForPush(): () => void {
  const push = appPushDeps();
  if (!push) return () => {};
  return push.account.subscribe((now, before) => {
    if (now.consent === 'none' && (before.consent !== 'none' || now.userId !== before.userId)) {
      void refreshPushToken(push);
    }
  });
}
