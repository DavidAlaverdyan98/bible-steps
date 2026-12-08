import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { now } from '@/lib/clock';
import { ProgressRing } from '@/ui/ProgressRing';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

export type TodayCardProps = { minutes: number; goal: number; firstDay: boolean };

function greetingKey(hour: number) {
  if (hour < 12) return 'home.morning' as const;
  if (hour < 18) return 'home.afternoon' as const;
  return 'home.evening' as const;
}

/** Today's ring and one encouraging line: never guilt (R8, R10). */
export function TodayCard({ minutes, goal, firstDay }: TodayCardProps) {
  const { t } = useTranslation();
  const met = minutes >= goal;
  const line = met
    ? t('home.goalMet')
    : firstDay
      ? t('home.firstDay')
      : t('home.minutesLeft', { count: goal - minutes });
  return (
    <View style={styles.row}>
      <ProgressRing minutes={minutes} goal={goal} />
      <View style={styles.text}>
        <Text variant="heading">{t(greetingKey(now().getHours()))}</Text>
        <Text color={met ? 'successText' : 'textMuted'}>{line}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.l },
  text: { flex: 1, gap: spacing.xs },
});
