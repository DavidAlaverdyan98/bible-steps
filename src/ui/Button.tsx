import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Pressable3D } from './Pressable3D';
import { Text } from './Text';
import { useTheme } from './theme';
import { radius, sizes, spacing, type Colors } from './tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'ghost';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  /** Full width, for the main action at the bottom of a screen. */
  fullWidth?: boolean;
  /** Spoken extra help, such as what will happen. */
  hint?: string;
};

type Look = {
  face: keyof Colors;
  edge: keyof Colors | null;
  label: keyof Colors;
  border?: keyof Colors;
};

const looks: Record<ButtonVariant, Look> = {
  primary: { face: 'primary', edge: 'primaryEdge', label: 'onPrimary' },
  secondary: { face: 'surface', edge: 'edge', label: 'primaryText', border: 'border' },
  success: { face: 'success', edge: 'successEdge', label: 'onSuccess' },
  danger: { face: 'error', edge: 'errorEdge', label: 'onError' },
  ghost: { face: 'background', edge: null, label: 'primaryText' },
};

const disabledLook: Look = { face: 'surfaceAlt', edge: null, label: 'textMuted' };

/** The chunky 3D button. Disabled: flat and grey. Loading: a spinner, not pressable. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
  hint,
}: ButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const look = inactive && variant !== 'ghost' ? disabledLook : looks[variant];

  return (
    <Pressable3D
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      faceColor={colors[look.face]}
      edgeColor={look.edge ? colors[look.edge] : null}
      borderColor={look.border ? colors[look.border] : undefined}
      radius={radius.m}
      style={fullWidth ? styles.fullWidth : styles.inline}
      faceStyle={styles.face}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={colors[look.label]} />
        ) : (
          <Text variant="button" color={look.label} align="center">
            {label}
          </Text>
        )}
      </View>
    </Pressable3D>
  );
}

const styles = StyleSheet.create({
  fullWidth: { alignSelf: 'stretch' },
  inline: { alignSelf: 'flex-start' },
  face: { minHeight: sizes.buttonMinHeight, justifyContent: 'center' },
  content: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
