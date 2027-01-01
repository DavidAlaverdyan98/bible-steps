import { router, Stack, useLocalSearchParams } from 'expo-router';

import { startSignUpReminder } from '@/features/account/signUpGate';
import { useShowAllLevels } from '@/features/dev/allLevels';
import { LessonPlayer, LessonUnavailable } from '@/features/lesson/LessonPlayer';
import { useLessonEntry } from '@/features/lesson/useLessonEntry';

function exit() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * After the Complete screen: back to where the lesson started (D106: no sign-up screen). Without an
 * account the first lesson starts the weekly "Save your progress" reminder (D104). Lessons never
 * need an account (R25).
 */
function finished() {
  startSignUpReminder();
  exit();
}

export default function LessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  // D95: with "Show all levels" on (development builds), a locked lesson plays in test mode.
  const entry = useLessonEntry(lessonId, useShowAllLevels());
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
          onOpenPerson={(personId) => {
            if (!entry.value.testMode) startSignUpReminder();
            router.replace({ pathname: '/people/[personId]', params: { personId } });
          }}
        />
      ) : (
        <LessonUnavailable onHome={exit} />
      )}
    </>
  );
}
