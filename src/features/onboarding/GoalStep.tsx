import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { GoalMinutes } from '@/domain/config.ts';
import { today } from '@/lib/clock';
import { useCurrentCourseId } from '@/state/course';
import { useNextLesson } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { GoalOptions } from './GoalOptions';
import { OnboardingHeader } from './OnboardingHeader';

export type GoalStepProps = {
  onBack: () => void;
  /** Onboarding is done; `lessonId` is the first lesson of the chosen course, if any. */
  onDone: (lessonId: string | null) => void;
};

/** S03: the daily goal, 10 preselected. Choosing it finishes onboarding (R1). */
export function GoalStep({ onBack, onDone }: GoalStepProps) {
  const { t } = useTranslation();
  const [goal, setGoal] = useState<GoalMinutes>(useSettings.getState().dailyGoal);
  const next = useNextLesson(useCurrentCourseId());
  const finish = () => {
    const { setDailyGoal, completeOnboarding } = useSettings.getState();
    setDailyGoal(goal, today());
    completeOnboarding();
    onDone(next?.lesson.id ?? null);
  };
  return (
    <Screen
      scroll
      footer={<Button label={t('onboarding.startFirst')} onPress={finish} fullWidth />}
    >
      <OnboardingHeader step={2} onBack={onBack} />
      <View style={styles.hero}>
        <Hero mood="happy" size="s" say={t('onboarding.goalHint')} />
      </View>
      <Text variant="title">{t('onboarding.goalTitle')}</Text>
      <GoalOptions value={goal} onChange={setGoal} />
      <Text color="textMuted">{t('onboarding.goalLater')}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ hero: { alignItems: 'flex-start' } });
