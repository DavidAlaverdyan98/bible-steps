import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { appFriendsDeps } from '@/features/friends/appFriends';
import { FriendProfileScreen } from '@/features/friends/FriendProfileScreen';
import { useFriends } from '@/features/friends/friendsFlow';

/** S21 Friend profile (R35, R36): read from the list S19 loaded; nothing is fetched per person. */
export default function FriendProfileRoute() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const friend = useFriends((s) => s.friends.find((f) => f.userId === userId) ?? null);
  const deps = appFriendsDeps();
  if (!deps) return <Redirect href="/friends" />;
  return (
    <FriendProfileScreen
      friend={friend}
      deps={deps}
      onBack={() => router.back()}
      onGone={() => router.back()}
    />
  );
}
