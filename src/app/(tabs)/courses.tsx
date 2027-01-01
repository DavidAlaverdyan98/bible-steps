import { router } from 'expo-router';

import { CoursesScreen } from '@/features/courses/CoursesScreen';
import { chooseHomeCourse } from '@/state/course';

/** S14. D106: a course opens on Home (the Learn tab), at its current lesson; no course page. */
export default function CoursesTab() {
  return (
    <CoursesScreen
      onOpenCourse={(courseId) => {
        chooseHomeCourse(courseId);
        router.navigate('/');
      }}
      onOpenPeople={() => router.push('/people')}
    />
  );
}
