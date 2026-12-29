import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { env } from '@/config/env';
import { getCourses, getLessons } from '@/content/loader';
import type { Course } from '@/content/schema';
import { PEOPLE } from '@/content/peopleData';
import { folderPeople } from '@/features/people/folderPeople';
import { PeopleFolderCard } from '@/features/people/PeopleFolderCard';
import { useCurrentCourseId } from '@/state/course';
import { usePeople } from '@/state/people';
import { useContentLanguage, useLessonStates } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { spacing } from '@/ui/tokens';

import { CourseCard } from './CourseCard';
import { useCourseActions } from './useCourseActions';

/**
 * R2–R7: all courses stay open, with one shared goal. D98: the Bible Heroes folder has its own
 * place between "My courses" and "Add a course", since it isn't a course to add.
 */
export function CoursesScreen({
  onOpenCourse,
  onOpenPeople,
}: {
  onOpenCourse: (courseId: string) => void;
  onOpenPeople: () => void;
}) {
  const { t } = useTranslation();
  const road = useRoadColors();
  const current = useCurrentCourseId();
  const enrolled = useSettings((s) => s.activeCourses);
  const courses = getCourses();
  const people = usePeople();
  const rows = (courses.ok ? courses.value : []).map((course) => ({
    course,
    enrollment: enrolled.find((c) => c.courseId === course.id),
  }));
  const shown = people.map((p) => p.person);
  const icons = folderPeople(
    PEOPLE.map((p) => p.id),
    shown.map((p) => p.id),
  ).flatMap((id) => shown.find((p) => p.id === id)?.icon ?? []);
  /** "My courses" (active) or "Add a course" (the rest); nothing when empty. */
  const section = (active: boolean) => {
    const group = rows.filter((row) => Boolean(row.enrollment?.active) === active);
    return group.length ? (
      <View style={styles.group}>
        <Text
          variant="label"
          accessibilityRole="header"
          style={styles.caps}
          color={{ value: road.muted }}
        >
          {active ? t('me.myCourses') : t('courses.addSection')}
        </Text>
        {group.map(({ course, enrollment }) => (
          <CatalogCourse
            key={course.id}
            course={course}
            active={active}
            added={!!enrollment}
            learning={active && current === course.id}
            onContinue={() => onOpenCourse(course.id)}
          />
        ))}
      </View>
    ) : null;
  };
  return (
    <Screen scroll aboveTabs background={road.sky}>
      <View>
        <Text variant="title">{t('courses.title')}</Text>
        <Text variant="caption" color={{ value: road.muted }}>
          {t('courses.subtitle')}
        </Text>
      </View>
      {section(true)}
      {/* D98: hidden when this build shows nobody (production: no approved lessons yet, R23). */}
      {people.length > 0 ? (
        <PeopleFolderCard count={people.length} icons={icons} onOpen={onOpenPeople} />
      ) : null}
      {section(false)}
    </Screen>
  );
}

function CatalogCourse({
  course,
  active,
  added,
  learning,
  onContinue,
}: {
  course: Course;
  active: boolean;
  added: boolean;
  learning: boolean;
  onContinue: () => void;
}) {
  const lang = useContentLanguage();
  const actions = useCourseActions();
  const lessons = useLessonStates(course.id);
  const current = lessons.find((l) => l.state === 'current') ?? lessons.at(-1);
  // Don't promise both languages when a draft is available in only one.
  const other = !added && getLessons(course.id, lang === 'hy' ? 'en' : 'hy', env.contentChannel);
  const bilingual =
    other &&
    other.ok &&
    lessons.every((l) => !l.entry.isFallbackLanguage) &&
    other.value.every((l) => !l.isFallbackLanguage);
  return (
    <CourseCard
      id={course.id}
      title={course.title[lang]}
      description={course.description[lang]}
      levels={course.levels.length}
      total={lessons.length}
      bilingual={bilingual}
      progress={
        added && current
          ? {
              level: current.entry.lesson.level,
              done: lessons.filter((l) => l.state === 'done').length,
            }
          : undefined
      }
      learning={learning}
      onAction={active ? onContinue : () => actions.add(course.id)}
      onRemove={active ? () => actions.remove(course.id) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.m },
  caps: { textTransform: 'uppercase' },
});
