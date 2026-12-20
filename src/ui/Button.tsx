import Ionicons from '@expo/vector-icons/Ionicons';
import type { Ref } from 'react';
import { ActivityIndicator, StyleSheet, View, type HostInstance } from 'react-native';

import { moments } from '@/lib/moments';

import type { IconName } from './IconButton';
import { Pressable3D } from './Pressable3D';
import { Text } from './Text';
import { useTheme } from './theme';
import { radius, sizes, spacing, type Colors } from './tokens';

export type ButtonVariant =
  | 'safe'
  | 'destructive'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'danger'
  | 'ghost'
  | 'correct'
  | 'acknowledge';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** Check and other actions with their own feedback can opt out. */
  pressSound?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** Full width, for the main action at the bottom of a screen. */
  fullWidth?: boolean;
  /** Spoken extra help, such as what will happen. */
  hint?: string;
  /** What screen readers say instead of the label, when the label alone is ambiguous ("Add" on a list of courses). */
  spokenLabel?: string;
  /** A decorative icon before the label (the label is what screen readers say). */
  icon?: IconName;
  /** E.g. for a Sheet to move screen-reader focus to this button. */
  ref?: Ref<HostInstance>;
};

type Look = {
  face: keyof Colors;
  edge: keyof Colors | null;
  label: keyof Colors;
  border?: keyof Colors;
};

const looks: Record<ButtonVariant, Look> = {
  safe: { face: 'sheetAction', edge: 'primaryEdge', label: 'onPrimary' },
  destructive: {
    face: 'errorSoft',
    edge: 'answerBorder',
    border: 'answerBorder',
    label: 'errorText',
  },
  primary: { face: 'primary', edge: 'primaryEdge', label: 'onPrimary' },
  secondary: { face: 'surface', edge: 'edge', label: 'primaryText', border: 'border' },
  success: { face: 'success', edge: 'successEdge', label: 'onSuccess' },
  correct: { face: 'correctAction', edge: 'correctEdge', label: 'onSuccess' },
  acknowledge: { face: 'acknowledge', edge: 'acknowledgeEdge', label: 'onAcknowledge' },
  danger: { face: 'error', edge: 'errorEdge', label: 'onError' },
  ghost: { face: 'background', edge: null, label: 'primaryText' },
};

const disabledLook: Look = { face: 'surfaceAlt', edge: null, label: 'textMuted' };

/** The chunky 3D button. Disabled: flat and grey. Loading: a spinner, not pressable. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  pressSound = ['primary', 'safe', 'success', 'correct', 'acknowledge'].includes(variant),
  disabled = false,
  loading = false,
  fullWidth = false,
  hint,
  spokenLabel,
  icon,
  ref,
}: ButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const look = inactive && variant !== 'ghost' ? disabledLook : looks[variant];

  return (
    <Pressable3D
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel ?? label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={() => {
        if (pressSound) moments.button();
        onPress();
      }}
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
          <>
            {icon ? (
              <Ionicons
                name={icon}
                size={sizes.icon}
                color={colors[look.label]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            ) : null}
            <Text style={styles.label} variant="button" color={look.label} align="center">
              {label}
            </Text>
          </>
        )}
      </View>
    </Pressable3D>
  );
}

const styles = StyleSheet.create({
  label: { flexShrink: 1 },
  fullWidth: { alignSelf: 'stretch' },
  inline: { alignSelf: 'flex-start' },
  face: { minHeight: sizes.buttonMinHeight, justifyContent: 'center' },
  content: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.m,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.s,
  },
});
