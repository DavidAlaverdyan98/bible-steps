import { router, Stack, useLocalSearchParams } from 'expo-router';

import { offerSignUpNow } from '@/features/account/signUpGate';
import { useShowAllLevels } from '@/features/dev/allLevels';
import { LessonPlayer, LessonUnavailable } from '@/features/lesson/LessonPlayer';
import { useLessonEntry } from '@/features/lesson/useLessonEntry';

function exit() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * After the Complete screen: S11 once, after the first lesson done without an account, with
 * "Not now" (R25, D104). Lessons never need an account.
 */
function finished() {
  if (offerSignUpNow()) router.replace({ pathname: '/sign-up', params: { from: 'lesson' } });
  else exit();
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
        />
      ) : (
        <LessonUnavailable onHome={exit} />
      )}
    </>
  );
}
