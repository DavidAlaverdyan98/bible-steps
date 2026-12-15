import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, StyleSheet, View } from 'react-native';

import { env } from '@/config/env';
import { getLesson } from '@/content/loader';
import { practiceSize, type ReviewItem } from '@/domain/review.ts';
import type { Exercise } from '@/domain/types.ts';
import { speed } from '@/lib/speed';
import { usePacks } from '@/state/packs';
import { useDueItems } from '@/state/review';
import { useContentLanguage, useTodayGoal, useTodayMinutes } from '@/state/selectors';
import { EmptyState } from '@/ui/EmptyState';
import { Hero } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { ExerciseView } from '../lesson/ExerciseView';
import { LeaveSheet } from '../lesson/LeaveSheet';
import { LessonComplete } from '../lesson/LessonComplete';
import { LessonUnavailable } from '../lesson/LessonPlayer';
import { useLessonPlayer, type PlayerOptions } from '../lesson/useLessonPlayer';
import { planPractice, type PracticePlan } from './practicePlan';

export type PracticeScreenProps = Pick<PlayerOptions, 'random' | 'moments'> & {
  onExit: () => void;
};

/**
 * S15: due items of active courses, weakest first, sized to the time left in today's goal
 * (R19, D8). The session is planned once, when the screen opens.
 */
export function PracticeScreen({ onExit, random, moments }: PracticeScreenProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const due = useDueItems();
  const left = useTodayGoal() - useTodayMinutes();
  const packsRevision = usePacks((s) => s.revision);
  const planned = useMemo(() => {
    // The exercise in the app language, as this build's channel shows its lesson (R23, D32).
    const find = (item: ReviewItem): Exercise | null => {
      const entry = getLesson(item.lessonId, lang, env.contentChannel);
      return entry.ok
        ? (entry.value.lesson.exercises.find((e) => e.id === item.exerciseId) ?? null)
        : null;
    };
    void packsRevision; // a dependency only (R22): downloaded lessons can hold due exercises
    return planPractice(due, practiceSize(left), lang, find);
  }, [due, left, lang, packsRevision]);
  // Frozen when the screen opens: answering changes the queue, not this session.
  const [plan] = useState(planned);

  if (!plan) {
    return (
      <Screen>
        <EmptyState
          line={t('practice.empty')}
          mood="happy"
          action={{ label: t('lesson.backHome'), onPress: onExit }}
        />
      </Screen>
    );
  }
  return <PracticeSession plan={plan} onExit={onExit} random={random} moments={moments} />;
}

function PracticeSession({
  plan,
  onExit,
  random,
  moments,
}: PracticeScreenProps & { plan: PracticePlan }) {
  const { t } = useTranslation();
  const player = useLessonPlayer(plan, {
    random,
    moments,
    practice: { courseId: plan.courseId },
  });
  const [leaving, setLeaving] = useState(false);
  const { stage } = player;
  const inSession = stage.name === 'exercise';

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (inSession) setLeaving(true);
      else onExit();
      return true;
    });
    return () => subscription.remove();
  }, [inSession, onExit]);

  // D70: after the last exercise, Continue leads elsewhere: nothing to time.
  useEffect(() => {
    if (!inSession) speed.cancel();
  }, [inSession]);

  switch (stage.name) {
    case 'intro':
    case 'failed':
      return <LessonUnavailable onHome={onExit} />;
    case 'exercise': {
      const first = stage.session.answered === 0 && stage.checked === null;
      return (
        <>
          <ExerciseView
            key={stage.session.answered - (stage.checked ? 1 : 0)}
            stage={stage}
            progress={player.progress ?? { done: 0, total: 1 }}
            onSelect={player.select}
            onMismatch={player.mismatch}
            onCheck={player.check}
            onContinue={player.proceed}
            onClose={() => setLeaving(true)}
            closeLabel={t('practice.close')}
            header={
              <View style={styles.header}>
                {first ? <Hero mood="thinking" size="s" say={t('practice.start')} /> : null}
                <Text variant="label" color="textMuted">
                  {t('practice.header', { count: plan.dueToday })}
                </Text>
              </View>
            }
          />
          <LeaveSheet
            visible={leaving}
            practice
            onLeave={onExit}
            onStay={() => setLeaving(false)}
          />
        </>
      );
    }
    case 'complete': {
      const strengthened = (stage.result.practiceAnswers ?? []).filter((a) => a.correct).length;
      return (
        <LessonComplete
          result={stage.result}
          moment={stage.moment}
          fromMinutes={stage.fromMinutes}
          fromStreak={stage.fromStreak}
          summary={t('practice.strengthened', { count: strengthened })}
          onContinue={onExit}
        />
      );
    }
  }
}

const styles = StyleSheet.create({
  header: { gap: spacing.s },
});
