import type { ApiError, Backend } from '@/api/backend';
import type { AvatarId } from '@/domain/avatars.ts';
import type { createAccountStore } from '@/state/account';

export type ProfileSaveError =
  | 'taken'
  | 'not_allowed'
  | 'length'
  | 'characters'
  | 'dots'
  | 'offline'
  | 'failed';

export type ProfileSaveResult = { ok: true } | { ok: false; error: ProfileSaveError };

function mapError(error: ApiError): ProfileSaveError {
  if (error.kind === 'offline') return 'offline';
  if (error.kind === 'server') {
    switch (error.code) {
      case 'username_taken':
        return 'taken';
      case 'username_not_allowed':
        return 'not_allowed';
      case 'username_length':
        return 'length';
      case 'username_characters':
        return 'characters';
      case 'username_dots':
        return 'dots';
    }
  }
  return 'failed';
}

/**
 * R26, R37, D19: saves username and preset avatar on the server, refreshes once on 401, and
 * updates the cached profile on success (never optimistically: the server owns uniqueness).
 */
export async function saveProfile(
  backend: Pick<Backend, 'updateProfile' | 'refreshSession'>,
  account: Pick<ReturnType<typeof createAccountStore>, 'getState'>,
  values: { username: string; avatarId: AvatarId },
): Promise<ProfileSaveResult> {
  let reply = await backend.updateProfile(values);
  if (!reply.ok && reply.error.kind === 'unauthorized') {
    const fresh = await backend.refreshSession();
    if (!fresh.ok) return { ok: false, error: mapError(fresh.error) };
    reply = await backend.updateProfile(values);
  }
  if (!reply.ok) return { ok: false, error: mapError(reply.error) };
  account.getState().setProfile(reply.value);
  return { ok: true };
}
