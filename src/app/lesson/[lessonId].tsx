import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { mustSignUp } from '@/features/account/signUpGate';
import { useShowAllLevels } from '@/features/dev/allLevels';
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
  // D95: with "Show all levels" on (development builds), a locked lesson plays in test mode.
  const entry = useLessonEntry(lessonId, useShowAllLevels());
  // Decided once, when the lesson opens (R25, D34).
  const [blocked] = useState(mustSignUp);
  if (blocked) return <Redirect href="/sign-up" />;
  return (
    <>
      {/* No iOS swipe-back: leaving a lesson always asks first. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      {entry.ok ? (
        <LessonPlayer
          entry={entry.value}
          testMode={entry.value.testMode}
          onExit={exit}
          onFinished={entry.value.testMode ? exit : finished}
          onOpenPerson={(personId) =>
            entry.value.testMode || !mustSignUp()
              ? router.replace({ pathname: '/people/[personId]', params: { personId } })
              : router.replace('/sign-up')
          }
        />
      ) : (
        <LessonUnavailable onHome={exit} />
      )}
    </>
  );
}
