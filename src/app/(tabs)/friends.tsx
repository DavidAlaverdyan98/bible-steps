import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { accountDeps } from '@/features/account/appAccount';
import { appChallengesDeps } from '@/features/challenges/appChallenges';
import { loadChallenges } from '@/features/challenges/challengesFlow';
import { ChallengesSection } from '@/features/challenges/ChallengesSection';
import { useShownChallenges } from '@/features/challenges/useShownChallenges';
import { appFriendsDeps } from '@/features/friends/appFriends';
import { loadFriends, useFriends } from '@/features/friends/friendsFlow';
import { FriendsScreen } from '@/features/friends/FriendsScreen';
import { FriendsGateScreen } from '@/features/profile/FriendsGateScreen';
import { refreshProfile } from '@/features/profile/refreshProfile';
import { saveProfile } from '@/features/profile/saveProfile';
import { now } from '@/lib/clock';
import { useAccount } from '@/state/account';

/** Friends tab (S19): asks for username & avatar (S18) on the first visit, then the list and the
    challenges (Task 4.5). */
export default function FriendsTab() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);
  const usernameReset = useAccount((s) => s.usernameReset);
  const friends = appFriendsDeps();
  const challengeDeps = appChallengesDeps();
  const challenges = useShownChallenges();
  const hasFriends = useFriends((s) => s.friends.length > 0);
  const ready = signedIn && username !== null && !usernameReset && friends !== null;

  const reload = useCallback(async () => {
    await Promise.all([
      friends ? loadFriends(friends) : undefined,
      challengeDeps ? loadChallenges(challengeDeps) : undefined,
    ]);
  }, [friends, challengeDeps]);

  // Every time the tab comes into view: requests and streaks change while you're away.
  useFocusEffect(
    useCallback(() => {
      if (ready) void reload();
    }, [ready, reload]),
  );

  const onRefreshProfile = useCallback(async () => {
    const deps = accountDeps();
    if (deps) await refreshProfile(deps.backend, useAccount);
  }, []);

  // D80: a rename by David shows the next time Friends opens. (Without a username yet, the gate
  // reads the profile itself.)
  const hasUsername = signedIn && username !== null;
  useFocusEffect(
    useCallback(() => {
      if (hasUsername) void onRefreshProfile();
    }, [hasUsername, onRefreshProfile]),
  );

  return (
    <FriendsGateScreen
      signedIn={signedIn && friends !== null}
      username={username}
      avatarId={avatarId}
      usernameReset={usernameReset}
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
          challenges={
            challengeDeps ? (
              <ChallengesSection
                challenges={challenges}
                now={now().toISOString()}
                hasFriends={hasFriends}
                onOpen={(id) => router.push({ pathname: '/challenge/[id]', params: { id } })}
                onNew={() => router.push('/challenge/new')}
              />
            ) : null
          }
        />
      ) : null}
    </FriendsGateScreen>
  );
}
