import { router, Stack } from 'expo-router';

import { PracticeScreen } from '@/features/practice/PracticeScreen';

function exit() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** S15 Practice, opened from Home. Works without an account (D104). */
export default function PracticeRoute() {
  return (
    <>
      {/* No iOS swipe-back: leaving a session always asks first. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <PracticeScreen onExit={exit} />
    </>
  );
}
