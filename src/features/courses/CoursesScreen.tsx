import { useTranslation } from 'react-i18next';

import { getCourses } from '@/content/loader';
import { useSettings } from '@/state/settings';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { CourseCard } from './CourseCard';
import { useCourseActions } from './useCourseActions';

/** S14: every course, open to all (R2, R3), as many as you like (R6); removing keeps progress (R5). */
export function CoursesScreen({ onOpenCourse }: { onOpenCourse: (courseId: string) => void }) {
  const { t } = useTranslation();
  const enrolled = useSettings((s) => s.activeCourses);
  const actions = useCourseActions();
  const courses = getCourses();
  return (
    <Screen scroll>
      <Text variant="title">{t('courses.title')}</Text>
      {(courses.ok ? courses.value : []).map((course) => {
        const mine = enrolled.find((c) => c.courseId === course.id);
        return (
          <CourseCard
            key={course.id}
            course={course}
            active={mine?.active === true}
            added={mine !== undefined}
            onAdd={() => actions.add(course.id)}
            onContinue={() => onOpenCourse(course.id)}
            onRemove={() => actions.remove(course.id)}
          />
        );
      })}
    </Screen>
  );
}
