import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { sizes, spacing } from './tokens';

/** Flame + number; read as "Streak: 5 days". */
export function StreakChip({ days }: { days: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('ui.streak', { count: days })}
      style={styles.chip}
    >
      <Ionicons name="flame" size={sizes.icon} color={colors.streak} />
      <Text variant="heading" color="streakText">
        {days}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.touchTarget,
  },
});
