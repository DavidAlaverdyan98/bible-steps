import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { GOAL_OPTIONS, type GoalMinutes } from '@/domain/config.ts';
import { OptionCard } from '@/ui/OptionCard';
import { spacing } from '@/ui/tokens';

export type GoalOptionsProps = { value: GoalMinutes; onChange: (minutes: GoalMinutes) => void };

/** 5, 10, 15 or 20 minutes a day, each with a word (R1, S03). Used in onboarding and Me. */
export function GoalOptions({ value, onChange }: GoalOptionsProps) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('me.goal')} style={styles.list}>
      {GOAL_OPTIONS.map((minutes, i) => (
        <OptionCard
          key={minutes}
          text={t('onboarding.goalOption', {
            count: minutes,
            word: t(`onboarding.goalWord.${minutes}`),
          })}
          position={i + 1}
          total={GOAL_OPTIONS.length}
          state={minutes === value ? 'selected' : 'idle'}
          onPress={() => onChange(minutes)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.m } });
