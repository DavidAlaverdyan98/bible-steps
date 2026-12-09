import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { getCourses } from '@/content/loader';
import { useCurrentCourseId } from '@/state/course';
import {
  useContentLanguage,
  useFirstDay,
  useLessonStates,
  useStreak,
  useTodayGoal,
  useTodayMinutes,
  type LessonWithState,
} from '@/state/selectors';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { StreakChip } from '@/ui/StreakChip';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { courseColorId, radius, spacing } from '@/ui/tokens';

import { CoursePath } from './CoursePath';
import { StoneSheet } from './StoneSheet';
import { TodayCard } from './TodayCard';

/** S04: the course, the streak, today's ring, Continue and the path (R4, R8, R10). */
export function HomeScreen({
  onOpenLesson,
  onRefresh,
}: {
  onOpenLesson: (lessonId: string) => void;
  /** Signed in: pull down to sync now (docs/architecture.md, "The phone's sync engine"). */
  onRefresh?: (() => Promise<unknown>) | undefined;
}) {
  const { t } = useTranslation();
  const { course: colorsOf } = useTheme();
  const lang = useContentLanguage();
  const courseId = useCurrentCourseId();
  const courses = getCourses();
  const course = courses.ok ? courses.value.find((c) => c.id === courseId) : undefined;
  const lessons = useLessonStates(courseId);
  const minutes = useTodayMinutes();
  const goal = useTodayGoal();
  const streak = useStreak();
  const firstDay = useFirstDay();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = onRefresh
    ? {
        refreshing,
        onRefresh: () => {
          setRefreshing(true);
          void onRefresh().finally(() => setRefreshing(false));
        },
      }
    : undefined;
  const [stone, setStone] = useState<LessonWithState | null>(null);
  const next = lessons.find((l) => l.state === 'current')?.entry.lesson;
  const color = colorsOf(courseColorId(courseId));

  const open = (lessonId: string) => {
    setStone(null);
    onOpenLesson(lessonId);
  };

  return (
    <>
      <Screen scroll refresh={refresh}>
        <View style={styles.top}>
          <View style={[styles.chip, { backgroundColor: color.fill }]}>
            <Text variant="label" color={{ value: color.label }}>
              {course?.title[lang] ?? ''}
            </Text>
          </View>
          <StreakChip days={streak.current} />
        </View>
        <TodayCard minutes={minutes} goal={goal} firstDay={firstDay} />
        {next ? (
          <Button
            label={t('home.continue', { title: next.title })}
            onPress={() => open(next.id)}
            fullWidth
          />
        ) : (
          <Card>
            {/* No lessons at all (production before any is approved) is not "all done". */}
            <Text align="center">
              {t(lessons.length === 0 ? 'home.noLessons' : 'home.allDone')}
            </Text>
          </Card>
        )}
        {course ? (
          <CoursePath course={course} lang={lang} lessons={lessons} onStone={setStone} />
        ) : null}
      </Screen>
      <StoneSheet stone={stone} onStart={open} onClose={() => setStone(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { borderRadius: radius.round, paddingHorizontal: spacing.l, paddingVertical: spacing.s },
});
