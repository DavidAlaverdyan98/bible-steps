import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { appChallengesDeps } from '@/features/challenges/appChallenges';
import { ChallengeScreen } from '@/features/challenges/ChallengeScreen';
import { loadChallenges } from '@/features/challenges/challengesFlow';
import { useShownChallenges } from '@/features/challenges/useShownChallenges';
import { appFriendsDeps } from '@/features/friends/appFriends';
import { useFriends } from '@/features/friends/friendsFlow';
import { now } from '@/lib/clock';

/** S23 Challenge (R38–R40, D21, D78): read from the list in memory; nothing is saved per person. */
export default function ChallengeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const challenge = useShownChallenges().find((c) => c.id === id) ?? null;
  const friends = useFriends((s) => s.friends);
  const deps = appChallengesDeps();
  if (!deps) return <Redirect href="/friends" />;
  return (
    <ChallengeScreen
      challenge={challenge}
      now={now().toISOString()}
      deps={deps}
      friendsDeps={appFriendsDeps()}
      friends={friends}
      onBack={() => router.back()}
      onGone={() => router.back()}
      onReload={() => void loadChallenges(deps)}
    />
  );
}
