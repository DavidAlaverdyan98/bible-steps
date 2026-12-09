import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { mustSignUp } from '@/features/account/signUpGate';
import { LessonPlayer, LessonUnavailable } from '@/features/lesson/LessonPlayer';
import { useLessonEntry } from '@/features/lesson/useLessonEntry';

function exit() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** After the Complete screen: S11 when the first lesson was done without an account (D34). */
function finished() {
  if (mustSignUp()) router.replace('/sign-up');
  else exit();
}

export default function LessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const entry = useLessonEntry(lessonId);
  // Decided once, when the lesson opens (R25, D34).
  const [blocked] = useState(mustSignUp);
  if (blocked) return <Redirect href="/sign-up" />;
  return (
    <>
      {/* No iOS swipe-back: leaving a lesson always asks first. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      {entry.ok ? (
        <LessonPlayer entry={entry.value} onExit={exit} onFinished={finished} />
      ) : (
        <LessonUnavailable onHome={exit} />
      )}
    </>
  );
}
