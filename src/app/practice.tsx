import { Redirect, router, Stack } from 'expo-router';
import { useState } from 'react';

import { mustSignUp } from '@/features/account/signUpGate';
import { PracticeScreen } from '@/features/practice/PracticeScreen';

function exit() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** S15 Practice, opened from Home. */
export default function PracticeRoute() {
  // Like a lesson: after the first lesson without an account, sign up first (R25, D34).
  const [blocked] = useState(mustSignUp);
  if (blocked) return <Redirect href="/sign-up" />;
  return (
    <>
      {/* No iOS swipe-back: leaving a session always asks first. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <PracticeScreen onExit={exit} />
    </>
  );
}
