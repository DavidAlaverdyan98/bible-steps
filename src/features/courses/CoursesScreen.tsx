import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { env } from '@/config/env';
import { emptyCourseMessage, getCourses, getLessons } from '@/content/loader';
import { LANGUAGES } from '@/domain/languages.ts';
import type { Course } from '@/content/schema';
import { useCurrentCourseId } from '@/state/course';
import { useContentLanguage, useLessonStates } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { spacing } from '@/ui/tokens';

import { CourseCard } from './CourseCard';
import { useCourseActions } from './useCourseActions';

/**
 * R2–R7: all courses stay open, with one shared goal. D106: tapping a course (or its button) shows
 * it on Home at its current lesson; a course not in my courses is added first (R2).
 */
export function CoursesScreen({ onOpenCourse }: { onOpenCourse: (courseId: string) => void }) {
  const { t } = useTranslation();
  const road = useRoadColors();
  const current = useCurrentCourseId();
  const enrolled = useSettings((s) => s.activeCourses);
  const courses = getCourses();
  const rows = (courses.ok ? courses.value : []).map((course) => ({
    course,
    enrollment: enrolled.find((c) => c.courseId === course.id),
  }));
  return (
    <Screen scroll aboveTabs background={road.sky}>
      <View>
        <Text variant="title">{t('courses.title')}</Text>
        <Text variant="caption" color={{ value: road.muted }}>
          {t('courses.subtitle')}
        </Text>
      </View>
      {[true, false].map((active) => {
        const group = rows.filter((row) => Boolean(row.enrollment?.active) === active);
        return group.length ? (
          <View key={String(active)} style={styles.group}>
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
                onOpen={() => onOpenCourse(course.id)}
              />
            ))}
          </View>
        ) : null;
      })}
    </Screen>
  );
}

function CatalogCourse({
  course,
  active,
  added,
  learning,
  onOpen,
}: {
  course: Course;
  active: boolean;
  added: boolean;
  learning: boolean;
  onOpen: () => void;
}) {
  const lang = useContentLanguage();
  const actions = useCourseActions();
  const lessons = useLessonStates(course.id);
  const current = lessons.find((l) => l.state === 'current') ?? lessons.at(-1);
  // Don't promise every language when a lesson is missing in one (D99).
  const allLanguages =
    !added &&
    lessons.length > 0 &&
    lessons.every((l) => !l.entry.isFallbackLanguage) &&
    LANGUAGES.filter((l) => l !== lang).every((other) => {
      const theirs = getLessons(course.id, other, env.contentChannel);
      return (
        theirs.ok &&
        theirs.value.length === lessons.length &&
        theirs.value.every((l) => !l.isFallbackLanguage)
      );
    });
  return (
    <CourseCard
      id={course.id}
      title={course.title[lang]}
      description={course.description[lang]}
      levels={course.levels.length}
      total={lessons.length}
      allLanguages={allLanguages}
      emptyMessage={emptyCourseMessage(course.id, lang, env.contentChannel)}
      progress={
        added && current
          ? {
              level: current.entry.lesson.level,
              done: lessons.filter((l) => l.state === 'done').length,
            }
          : undefined
      }
      learning={learning}
      onAction={() => {
        if (!active) actions.add(course.id);
        onOpen();
      }}
      onRemove={active ? () => actions.remove(course.id) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.m },
  caps: { textTransform: 'uppercase' },
});
