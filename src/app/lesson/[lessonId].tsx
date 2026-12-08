import { router, Stack, useLocalSearchParams } from 'expo-router';

import { LessonPlayer, LessonUnavailable } from '@/features/lesson/LessonPlayer';
import { useLessonEntry } from '@/features/lesson/useLessonEntry';

function exit() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function LessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const entry = useLessonEntry(lessonId);
  return (
    <>
      {/* No iOS swipe-back: leaving a lesson always asks first. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      {entry.ok ? (
        <LessonPlayer entry={entry.value} onExit={exit} />
      ) : (
        <LessonUnavailable onHome={exit} />
      )}
    </>
  );
}
