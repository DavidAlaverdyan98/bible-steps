import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { radius, spacing, type Colors } from './tokens';

export type BadgeTone = 'neutral' | 'info';

const tones: Record<BadgeTone, { fill: keyof Colors; text: keyof Colors }> = {
  neutral: { fill: 'surfaceAlt', text: 'textMuted' },
  info: { fill: 'primarySoft', text: 'primaryText' },
};

/** A small pill: Draft, Not translated yet, Locked. */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: colors[tones[tone].fill] }]}>
      <Text variant="caption" color={tones[tone].text}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderRadius: radius.round,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.xs,
  },
});
