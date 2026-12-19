import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { sizes, spacing } from './tokens';

type Base = {
  title: string;
  subtitle?: string;
  /** A short current value at the end of the row, e.g. "10 min" (Me's quick settings). */
  value?: string;
};
export type ListItemProps =
  | (Base & { onPress: () => void; toggle?: never })
  | (Base & { toggle: { value: boolean; onChange: (value: boolean) => void }; onPress?: never })
  | (Base & { onPress?: never; toggle?: never });

/** A settings row: title, optional subtitle, and a chevron (button) or a switch. */
export function ListItem({ title, subtitle, value, onPress, toggle }: ListItemProps) {
  const { colors } = useTheme();
  const text = (
    <View style={styles.text}>
      <Text variant="label">{title}</Text>
      {subtitle ? (
        <Text variant="caption" color="textMuted">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );

  if (toggle) {
    return (
      <View style={styles.row}>
        {text}
        <Switch
          accessibilityLabel={title}
          value={toggle.value}
          onValueChange={toggle.onChange}
          trackColor={{ false: colors.edge, true: colors.primary }}
          thumbColor={colors.surface}
          ios_backgroundColor={colors.edge}
        />
      </View>
    );
  }
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, value, subtitle].filter(Boolean).join(', ')}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceAlt }]}
      >
        {text}
        {value ? (
          <Text variant="label" color="textMuted" style={styles.value}>
            {value}
          </Text>
        ) : null}
        <Ionicons name="chevron-forward" size={sizes.icon} color={colors.textMuted} />
      </Pressable>
    );
  }
  return <View style={styles.row}>{text}</View>;
}

const styles = StyleSheet.create({
  row: {
    minHeight: sizes.touchTarget + spacing.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    paddingVertical: spacing.s,
    paddingHorizontal: spacing.xs,
  },
  text: { flex: 1, gap: spacing.xs / 2 },
  value: { flexShrink: 1, textAlign: 'right' },
});
