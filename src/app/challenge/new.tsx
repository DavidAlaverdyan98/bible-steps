import { Redirect, router } from 'expo-router';

import { appChallengesDeps } from '@/features/challenges/appChallenges';
import { NewChallengeScreen } from '@/features/challenges/NewChallengeScreen';
import { useFriends } from '@/features/friends/friendsFlow';

/** S24 New challenge (R38, D21, D78): friends from the list S19 loaded. */
export default function NewChallengeRoute() {
  const friends = useFriends((s) => s.friends);
  const deps = appChallengesDeps();
  if (!deps) return <Redirect href="/friends" />;
  return (
    <NewChallengeScreen
      friends={friends}
      deps={deps}
      onBack={() => router.back()}
      onAddFriend={() => router.replace('/friends/add')}
      onCreated={(id) => router.replace({ pathname: '/challenge/[id]', params: { id } })}
    />
  );
}
