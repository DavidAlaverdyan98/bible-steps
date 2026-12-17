import type { Backend } from '@/api/backend';
import type { createAccountStore } from '@/state/account';

/**
 * Reads this user's profile from the server and caches it, so a username set on another phone,
 * or a rename by David (D80), shows up. Offline or refused: the cached profile stays as it is.
 */
export async function refreshProfile(
  backend: Pick<Backend, 'readProfile'>,
  account: Pick<ReturnType<typeof createAccountStore>, 'getState'>,
): Promise<void> {
  const reply = await backend.readProfile();
  if (reply.ok) account.getState().setProfile(reply.value);
}
