import { AppState } from 'react-native';

import { useChallenges } from '@/features/challenges/challengesFlow';
import { moments } from '@/lib/moments';
import { useAccount } from '@/state/account';

import { useFriends } from './friendsFlow';

/** Compare confirmed lists only. Initial loads, previews and account resets are silent. */
export function followSocialSounds(): () => void {
  const stopFriends = useFriends.subscribe((next, before) => {
    if (next.friends === before.friends || AppState.currentState === 'background') return;
    // Incoming requests already play on the successful Accept response.
    if (
      before.requests.some(
        (r) => r.direction === 'outgoing' && next.friends.some((f) => f.userId === r.userId),
      )
    )
      moments.friend();
  });

  const stopChallenges = useChallenges.subscribe((next, before) => {
    if (
      next.challenges === before.challenges ||
      AppState.currentState === 'background' ||
      useAccount.getState().challengePushMuted
    )
      return;
    let joined = false;
    for (const challenge of next.challenges) {
      if (challenge.myStatus !== 'joined') continue;
      const old = before.challenges.find((c) => c.id === challenge.id);
      if (old?.myStatus !== 'joined' || old.status !== 'active') continue;
      if (challenge.status === 'completed') {
        moments.challengeDone();
        return;
      }
      if (
        challenge.createdByMe &&
        challenge.members.some(
          (member) =>
            !member.isMe &&
            member.status === 'joined' &&
            !old.members.some((m) => m.userId === member.userId && m.status === 'joined'),
        )
      )
        joined = true;
    }
    if (joined) moments.friend();
  });

  return () => {
    stopFriends();
    stopChallenges();
  };
}
