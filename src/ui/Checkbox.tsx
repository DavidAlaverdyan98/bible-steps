import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { borderWidth, sizes, spacing } from './tokens';

export type CheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** An optional link under the label, a separate button (e.g. "Privacy policy"). */
  link?: { label: string; onPress: () => void };
};

const BOX = 28;

/** A checkbox row: the whole row toggles; the link is its own button. */
export function Checkbox({ label, checked, onChange, link }: CheckboxProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
        onPress={() => onChange(!checked)}
        style={styles.toggle}
        hitSlop={spacing.xs}
      >
        <View
          style={[
            styles.box,
            {
              borderColor: checked ? colors.primary : colors.edge,
              backgroundColor: checked ? colors.primary : colors.surface,
            },
          ]}
        >
          {checked ? <Ionicons name="checkmark" size={BOX - 8} color={colors.onPrimary} /> : null}
        </View>
        <View style={styles.text}>
          <Text>{label}</Text>
        </View>
      </Pressable>
      {link ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={link.label}
          onPress={link.onPress}
          style={styles.link}
        >
          <Text variant="label" color="primaryText">
            {link.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    minHeight: sizes.touchTarget,
  },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: spacing.s,
    borderWidth: borderWidth.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  link: {
    marginLeft: BOX + spacing.m,
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
