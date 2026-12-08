import { router } from 'expo-router';

import { GoalStep } from '@/features/onboarding/GoalStep';

export default function GoalScreen() {
  return (
    <GoalStep
      onBack={() => router.back()}
      onDone={(lessonId) =>
        // Onboarding is done: the first lesson replaces it, and leaving the lesson lands on Home.
        lessonId
          ? router.replace({ pathname: '/lesson/[lessonId]', params: { lessonId } })
          : router.replace('/')
      }
    />
  );
}
