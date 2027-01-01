import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { appChallengesDeps } from '@/features/challenges/appChallenges';
import { ChallengeScreen } from '@/features/challenges/ChallengeScreen';
import { loadChallenges } from '@/features/challenges/challengesFlow';
import { useChallengeLookup } from '@/features/challenges/useChallengeLookup';
import { appFriendsDeps } from '@/features/friends/appFriends';
import { useFriends } from '@/features/friends/friendsFlow';
import { now } from '@/lib/clock';

/**
 * S23 Challenge (R38–R40, D21, D78): read from the list in memory, nothing saved per person. Opened
 * from a notification with the list not loaded, it loads it first (audit issue 15).
 */
export default function ChallengeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const friends = useFriends((s) => s.friends);
  const deps = appChallengesDeps();
  const { lookup, retry } = useChallengeLookup(id, deps);
  if (!deps) return <Redirect href="/friends" />;
  const challenge = lookup.kind === 'found' ? lookup.challenge : null;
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
      loading={lookup.kind === 'loading'}
      loadError={lookup.kind === 'failed' ? lookup.error : null}
      onRetry={retry}
    />
  );
}
