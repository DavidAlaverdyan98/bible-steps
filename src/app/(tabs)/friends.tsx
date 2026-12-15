import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { accountDeps } from '@/features/account/appAccount';
import { appFriendsDeps } from '@/features/friends/appFriends';
import { loadFriends } from '@/features/friends/friendsFlow';
import { FriendsScreen } from '@/features/friends/FriendsScreen';
import { FriendsGateScreen } from '@/features/profile/FriendsGateScreen';
import { saveProfile } from '@/features/profile/saveProfile';
import { useAccount } from '@/state/account';

/** Friends tab (S19): asks for username & avatar (S18) on the first visit, then the list. */
export default function FriendsTab() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);
  const friends = appFriendsDeps();
  const ready = signedIn && username !== null && friends !== null;

  const reload = useCallback(async () => {
    if (friends) await loadFriends(friends);
  }, [friends]);

  // Every time the tab comes into view: requests and streaks change while you're away.
  useFocusEffect(
    useCallback(() => {
      if (ready) void reload();
    }, [ready, reload]),
  );

  const onRefreshProfile = useCallback(async () => {
    const deps = accountDeps();
    if (!deps) return;
    const reply = await deps.backend.readProfile();
    if (reply.ok) useAccount.getState().setProfile(reply.value);
  }, []);

  return (
    <FriendsGateScreen
      signedIn={signedIn && friends !== null}
      username={username}
      avatarId={avatarId}
      onRefreshProfile={onRefreshProfile}
      onSignUp={() => router.push('/sign-up')}
      onSaveProfile={async (values) => {
        const deps = accountDeps();
        if (!deps) return { ok: false, error: 'offline' };
        return saveProfile(deps.backend, useAccount, values);
      }}
    >
      {friends ? (
        <FriendsScreen
          deps={friends}
          onReload={reload}
          onAddFriend={() => router.push('/friends/add')}
          onOpenFriend={(userId) =>
            router.push({ pathname: '/friends/[userId]', params: { userId } })
          }
        />
      ) : null}
    </FriendsGateScreen>
  );
}
