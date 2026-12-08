import { router } from 'expo-router';

import { CourseStep } from '@/features/onboarding/CourseStep';

export default function CourseScreen() {
  return <CourseStep onBack={() => router.back()} onDone={() => router.push('/onboarding/goal')} />;
}
