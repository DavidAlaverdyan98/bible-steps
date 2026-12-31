import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { toLang } from '@/domain/languages.ts';
import { deviceTimeZone, now, today } from '@/lib/clock';
import { newId } from '@/lib/ids';
import { useProgress } from '@/state/progress';
import { useNextLesson, useStreak, useTodayMinutes } from '@/state/selectors';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

const TEST_MINUTES = 4;

/**
 * Development only (on Me): saves fake finished lessons, e.g. to check the streak on the phone
 * across days without playing whole lessons.
 */
export function DevProgressPanel() {
  const { t, i18n } = useTranslation();
  const minutes = useTodayMinutes();
  const streak = useStreak();
  const count = useProgress((s) => s.results.length);
  const next = useNextLesson('simple-bible');

  const addTestResult = () => {
    const finishedAt = now();
    useProgress.getState().addResult({
      clientResultId: newId(),
      kind: 'lesson',
      courseId: 'simple-bible',
      lessonId: next?.lesson.id ?? 'sb-1-01',
      lang: toLang(i18n.language),
      startedAt: new Date(finishedAt.getTime() - TEST_MINUTES * 60_000).toISOString(),
      finishedAt: finishedAt.toISOString(),
      timeZone: deviceTimeZone(),
      localDate: today(),
      estMinutes: TEST_MINUTES,
      exerciseCount: 6,
      mistakes: 0,
      wrongExerciseIds: [],
      isRepeat: next === null,
      sync: 'local',
    });
  };

  return (
    <Card>
      <View style={styles.stack}>
        <Text variant="heading">{t('dev.progressTitle')}</Text>
        <Text>{t('dev.minutesToday', { minutes })}</Text>
        <Text>{t('dev.streakDays', { days: streak.current })}</Text>
        <Text>{t('dev.savedLessons', { lessons: count })}</Text>
        <Button
          label={t('dev.addTestLesson', { count: TEST_MINUTES })}
          variant="secondary"
          onPress={addTestResult}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.s } });
