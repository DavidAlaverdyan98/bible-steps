import { router } from 'expo-router';

import { HomeScreen } from '@/features/home/HomeScreen';

export default function HomeTab() {
  return (
    <HomeScreen
      onOpenLesson={(lessonId) =>
        router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } })
      }
    />
  );
}
