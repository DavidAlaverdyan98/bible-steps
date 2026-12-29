import { router } from 'expo-router';

import { CoursesScreen } from '@/features/courses/CoursesScreen';

export default function CoursesTab() {
  return (
    <CoursesScreen
      onOpenCourse={(courseId) =>
        router.push({ pathname: '/course/[courseId]', params: { courseId } })
      }
      onOpenPeople={() => router.push('/people')}
    />
  );
}
