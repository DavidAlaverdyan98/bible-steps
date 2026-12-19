import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { getCourses } from '@/content/loader';
import { now } from '@/lib/clock';
import { afterPaint, speed } from '@/lib/speed';
import {
  useActiveCourseIds,
  useCourseChoice,
  useCurrentCourseId,
  useGoalSplit,
} from '@/state/course';
import { useDueItems } from '@/state/review';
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
import type { HeroMood } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { StreakChip } from '@/ui/StreakChip';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { courseColorId, radius, sizes, spacing } from '@/ui/tokens';

import { LocalSaveWarning } from '../lesson/LocalSaveWarning';
import { CoursePath } from './CoursePath';
import { CourseSwitcher } from './CourseSwitcher';
import { StoneSheet } from './StoneSheet';
import { TodayCard } from './TodayCard';

/** S04: the course, the streak, today's ring, Continue, Practice and the path (R4, R8–R10, R20). */
export function HomeScreen({
  onOpenLesson,
  onOpenCourses,
  onOpenPractice,
  onRefresh,
}: {
  onOpenLesson: (lessonId: string) => void;
  /** S15, shown only when items are due today (R20). */
  onOpenPractice: () => void;
  /** The Courses tab (S14). */
  onOpenCourses: () => void;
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
  const due = useDueItems().length;
  const [refreshing, setRefreshing] = useState(false);
  // D70: the first time Home is on screen ends the start-time measurement.
  useEffect(() => afterPaint(() => speed.homeShown()), []);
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
  const [switching, setSwitching] = useState(false);
  const activeIds = useActiveCourseIds();
  // R7, D14: with several courses, this course's share of the goal, as a hint only.
  const split = useGoalSplit();
  const share = courseId === null || split.size < 2 ? undefined : split.get(courseId);
  const choose = useCourseChoice((s) => s.choose);
  const next = lessons.find((l) => l.state === 'current')?.entry.lesson;
  const color = colorsOf(courseColorId(courseId ?? ''));
  const title = course?.title[lang] ?? '';
  // D36, docs/design.md: happy when today's goal is met; sleepy in late evening when unmet; else idle.
  const heroMood: HeroMood = minutes >= goal ? 'happy' : now().getHours() >= 20 ? 'sleepy' : 'idle';

  const open = (lessonId: string) => {
    setStone(null);
    onOpenLesson(lessonId);
  };

  return (
    <>
      <Screen fullBleed aboveTabs>
        <View style={styles.top}>
          {course ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.switchCourse', { course: title })}
              onPress={() => setSwitching(true)}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: color.fill },
                pressed && styles.pressed,
              ]}
            >
              <Text variant="button" color={{ value: color.label }}>
                {title}
              </Text>
            </Pressable>
          ) : (
            <View />
          )}
          <StreakChip days={streak.current} />
        </View>
        <CoursePath
          key={courseId}
          course={course}
          lang={lang}
          lessons={lessons}
          onStone={setStone}
          onOpen={open}
          heroMood={heroMood}
          refresh={refresh}
          header={
            <>
              <LocalSaveWarning />
              <TodayCard minutes={minutes} goal={goal} firstDay={firstDay} />
              {share !== undefined ? (
                <Text color="textMuted" align="center">
                  {t('home.split', { count: share, course: title })}
                </Text>
              ) : null}
              {courseId === null ? (
                <Card>
                  <Text align="center">{t('home.noCourse')}</Text>
                  <Button label={t('home.seeCourses')} onPress={onOpenCourses} fullWidth />
                </Card>
              ) : next ? (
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
              {due > 0 ? (
                <Button
                  label={t('home.practice', { count: due })}
                  icon="barbell-outline"
                  variant="secondary"
                  onPress={onOpenPractice}
                  fullWidth
                />
              ) : null}
            </>
          }
        />
      </Screen>
      <StoneSheet stone={stone} onStart={open} onClose={() => setStone(null)} />
      <CourseSwitcher
        visible={switching}
        courseIds={activeIds}
        currentId={courseId}
        onChoose={(id) => {
          choose(id);
          setSwitching(false);
        }}
        onAllCourses={() => {
          setSwitching(false);
          onOpenCourses();
        }}
        onClose={() => setSwitching(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  top: {
    paddingHorizontal: spacing.l,
    paddingTop: spacing.s,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.s,
  },
  chip: {
    flexShrink: 1,
    borderRadius: radius.round,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.s,
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
});
