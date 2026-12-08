import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from './theme';
import { sizes, type Colors } from './tokens';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export type IconButtonProps = {
  icon: IconName;
  /** Required: what the button does, read by screen readers. */
  label: string;
  onPress: () => void;
  color?: keyof Colors;
  disabled?: boolean;
};

/** A 48 × 48 icon-only button. */
export function IconButton({
  icon,
  label,
  onPress,
  color = 'textMuted',
  disabled,
}: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={sizes.icon} color={colors[color]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: sizes.touchTarget,
    height: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
});
