import type { Backend } from '@/api/backend';
import type { NotificationPermission, PushToken } from '@/lib/notifications';
import type { createAccountStore } from '@/state/account';

/* Challenge notifications on the phone (R40, D79): ask once after the first challenge, save this
   phone's Expo push token through update-profile, send it again when it changes, forget it at
   sign-out, and the Me switch. The phone's notification API is passed in, so tests use a fake. */

export type PushPort = {
  permission: () => Promise<NotificationPermission>;
  /** Asks the system if it still may; true if notifications are allowed afterwards. */
  ask: () => Promise<boolean>;
  token: () => Promise<PushToken | null>;
};

export type PushDeps = {
  backend: Pick<Backend, 'updateProfile'>;
  account: ReturnType<typeof createAccountStore>;
  port: PushPort;
  now: () => Date;
};

/** D79: the saved token is sent again once a day, in case the server dropped it. */
const RESEND_MS = 24 * 60 * 60 * 1000;

const ready = (deps: Pick<PushDeps, 'account'>) => {
  const s = deps.account.getState();
  return s.userId !== null && s.consent === 'none';
};

/** Saves this phone's token on the server unless it was saved in the last day. */
async function sendToken(deps: PushDeps): Promise<void> {
  if ((await deps.port.permission()) !== 'granted') return;
  const token = await deps.port.token();
  if (!token || !ready(deps)) return;
  const { pushToken, pushTokenSavedAt } = deps.account.getState();
  const now = deps.now();
  const fresh =
    pushTokenSavedAt !== null && now.getTime() - Date.parse(pushTokenSavedAt) < RESEND_MS;
  if (pushToken === token.token && fresh) return;
  const reply = await deps.backend.updateProfile({ pushToken: token });
  // Offline or refused: tried again at the next start.
  if (reply.ok) deps.account.getState().pushTokenSaved(token.token, now.toISOString());
}

/** D79: a token an offline sign-out left on the server is forgotten by the next account here. */
async function forgetLeftover(deps: Pick<PushDeps, 'backend' | 'account'>): Promise<void> {
  const left = deps.account.getState().pushToForget;
  if (left === null || !ready(deps)) return;
  const reply = await deps.backend.updateProfile({ forgetPushToken: left });
  if (reply.ok) deps.account.getState().rememberPushToForget(null);
}

/**
 * R40, D79: after the user creates or joins a challenge. The first time after signing in, the
 * system asks for permission (never at launch); allowed or not, the challenge flow doesn't ask again.
 */
export async function offerChallengePush(deps: PushDeps): Promise<void> {
  if (!ready(deps)) return;
  await forgetLeftover(deps);
  if (!deps.account.getState().pushAsked) {
    deps.account.getState().markPushAsked();
    if (!(await deps.port.ask())) return;
  }
  await sendToken(deps);
}

/**
 * At app start and after each sign-in: forget a token an offline sign-out left behind; then, once
 * notifications were offered, send the token again if it changed or a day has passed.
 */
export async function refreshPushToken(deps: PushDeps): Promise<void> {
  if (!ready(deps)) return;
  await forgetLeftover(deps);
  if (deps.account.getState().pushAsked) await sendToken(deps);
}

/**
 * D79: before sign-out, so this phone stops getting the account's notifications. Returns the token
 * still on the server if that failed (offline), for `rememberPushToForget` after the reset.
 */
export async function forgetPushToken(
  deps: Pick<PushDeps, 'backend' | 'account'>,
): Promise<string | null> {
  const token = deps.account.getState().pushToken;
  if (token === null) return null;
  const reply = await deps.backend.updateProfile({ forgetPushToken: token });
  if (!reply.ok) return token;
  deps.account.getState().pushTokenSaved(null);
  return null;
}

/**
 * Me → Challenge notifications (R40). Saved on the server first; false if that failed (the switch
 * stays as it was). Turning them on also asks and saves this phone's token.
 */
export async function setChallengePush(deps: PushDeps, on: boolean): Promise<boolean> {
  if (!ready(deps)) return false;
  const reply = await deps.backend.updateProfile({ challengePushMuted: !on });
  if (!reply.ok) return false;
  const { username, avatarId, challengePushMuted } = reply.value;
  deps.account.getState().setProfile({ username, avatarId, challengePushMuted });
  if (on) {
    deps.account.getState().markPushAsked();
    if (await deps.port.ask()) await sendToken(deps);
  }
  return true;
}
