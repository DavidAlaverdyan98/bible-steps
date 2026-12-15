import { router, useLocalSearchParams } from 'expo-router';

import { isInviteCode } from '@/domain/inviteLink.ts';
import { accountDeps } from '@/features/account/appAccount';
import { appFriendsDeps } from '@/features/friends/appFriends';
import { rememberInvite } from '@/features/friends/friendsFlow';
import { InviteLandingScreen } from '@/features/friends/InviteLandingScreen';
import { ProfileEditScreen } from '@/features/profile/ProfileEditScreen';
import { saveProfile } from '@/features/profile/saveProfile';
import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';

/** Where to go after the invite: Friends, or the rest of onboarding on a new phone. */
function leave() {
  router.replace(useSettings.getState().onboardingDone ? '/friends' : '/onboarding');
}

/** S22 Invite landing (R34, D20, D77): opened from https://<domain>/i/<code> or biblesteps://invite/<code>. */
export default function InviteRoute() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = typeof params.code === 'string' && isInviteCode(params.code) ? params.code : null;
  const signedIn = useAccount((s) => s.consent !== null);
  const consented = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);
  const friends = appFriendsDeps();

  // A username comes first (S18), as on the Friends tab; then the invite.
  if (consented && friends && username === null) {
    return (
      <ProfileEditScreen
        initialUsername={null}
        initialAvatarId={avatarId}
        firstTime
        onSave={async (values) => {
          const deps = accountDeps();
          if (!deps) return { ok: false, error: 'offline' };
          return saveProfile(deps.backend, useAccount, values);
        }}
      />
    );
  }

  const toAccount = (mode: 'sign_up' | 'sign_in' | 'consent') => {
    if (code) rememberInvite(code);
    router.push({ pathname: '/sign-up', params: { mode } });
  };

  return (
    <InviteLandingScreen
      code={code}
      deps={consented ? friends : null}
      onSignUp={() => toAccount(signedIn ? 'consent' : 'sign_up')}
      onSignIn={() => toAccount(signedIn ? 'consent' : 'sign_in')}
      onToFriends={leave}
      onLater={leave}
    />
  );
}
