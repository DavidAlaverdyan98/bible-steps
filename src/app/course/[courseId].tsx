import { router, useLocalSearchParams } from 'expo-router';

import { CourseScreen } from '@/features/courses/CourseScreen';

export default function CourseRoute() {
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  return (
    <CourseScreen
      courseId={courseId}
      onOpenLesson={(lessonId) =>
        router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } })
      }
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
