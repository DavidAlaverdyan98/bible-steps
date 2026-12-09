import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Pressable3D } from './Pressable3D';
import { useTheme } from './theme';
import { borderWidth, edgeDepth, radius, spacing } from './tokens';

type CardBase = { children: ReactNode; style?: StyleProp<ViewStyle> };

/** A card that is a button must say what it does to screen readers (AGENTS.md, accessibility). */
export type CardProps = CardBase &
  (
    | { onPress?: undefined; accessibilityLabel?: string }
    | {
        /** Makes the whole card a button that presses down. */
        onPress: () => void;
        accessibilityLabel: string;
      }
  );

/** A white block with a border and a 3D bottom edge. */
export function Card({ children, onPress, accessibilityLabel, style }: CardProps) {
  const { colors } = useTheme();
  if (onPress) {
    return (
      <Pressable3D
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        faceColor={colors.surface}
        edgeColor={colors.edge}
        borderColor={colors.border}
        radius={radius.m}
        style={style}
        faceStyle={styles.padding}
      >
        {children}
      </Pressable3D>
    );
  }
  return (
    <View style={[styles.static, style]} accessibilityLabel={accessibilityLabel}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { top: edgeDepth, backgroundColor: colors.edge, borderRadius: radius.m },
        ]}
      />
      <View
        style={[
          styles.padding,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: borderWidth.thin,
            borderRadius: radius.m,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  static: { paddingBottom: edgeDepth },
  padding: { padding: spacing.l, gap: spacing.s },
});
