import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { deviceTimeZone, now, today } from '@/lib/clock';
import { newId } from '@/lib/ids';
import { useProgress } from '@/state/progress';
import { useNextLesson, useStreak, useTodayMinutes } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

const TEST_MINUTES = 4;

/**
 * Development only, until Tasks 1.6 and 1.7: saves fake finished lessons so you can check on the
 * phone that progress survives closing the app and restarting the phone.
 */
export type DevProgressPanelProps = { onStartLesson?: (lessonId: string) => void };

export function DevProgressPanel({ onStartLesson }: DevProgressPanelProps) {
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
      lang: i18n.language === 'hy' ? 'hy' : 'en',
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

  const switchLanguage = () =>
    useSettings.getState().setUiLanguage(i18n.language === 'hy' ? 'en' : 'hy');

  return (
    <Card>
      <View style={styles.stack}>
        <Text variant="heading">{t('dev.progressTitle')}</Text>
        <Text>{t('dev.minutesToday', { count: minutes })}</Text>
        <Text>{t('dev.streakDays', { count: streak.current })}</Text>
        <Text>{t('dev.savedLessons', { count })}</Text>
        {next && onStartLesson ? (
          <Button label={t('dev.startLesson')} onPress={() => onStartLesson(next.lesson.id)} />
        ) : null}
        <Button
          label={t('dev.addTestLesson', { count: TEST_MINUTES })}
          variant="secondary"
          onPress={addTestResult}
        />
        <Button label={t('dev.switchLanguage')} variant="secondary" onPress={switchLanguage} />
        <Button
          label={t('dev.deleteProgress')}
          variant="ghost"
          onPress={() => useProgress.getState().resetAll()}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.s } });
