import { Pressable, StyleSheet } from 'react-native';

import { Text } from './Text';
import { sizes, spacing } from './tokens';

export type TextLinkProps = {
  label: string;
  onPress: () => void;
  /** `link` opens a page; `button` does something here (e.g. "Restore purchases"). */
  role?: 'link' | 'button';
  disabled?: boolean;
  /** While it works: dimmed and read as busy. */
  busy?: boolean;
};

/**
 * A quiet text link: no background or border, the label in the link colour, and still a full
 * 48 dp touch target. The text wraps instead of being cut at large text sizes.
 */
export function TextLink({ label, onPress, role = 'link', disabled, busy }: TextLinkProps) {
  const inactive = Boolean(disabled || busy);
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: Boolean(busy) }}
      onPress={onPress}
      disabled={inactive}
      hitSlop={spacing.xs}
      style={({ pressed }) => [styles.link, (pressed || inactive) && styles.dim]}
    >
      <Text variant="label" color="primaryText" align="center">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    minHeight: sizes.touchTarget,
    minWidth: sizes.touchTarget,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.s,
    flexShrink: 1,
  },
  dim: { opacity: 0.6 },
});
