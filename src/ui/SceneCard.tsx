import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useRoadColors } from './theme';
import { borderWidth, edgeDepth, radius, spacing } from './tokens';

/** S10: a card on the scene background (Me): the road's panel colours, a border and a 3D edge. */
export function SceneCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useRoadColors();
  return (
    <View style={styles.outer}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { top: edgeDepth, backgroundColor: c.pillEdge, borderRadius: radius.m },
        ]}
      />
      <View style={[styles.face, { backgroundColor: c.panel, borderColor: c.border }, style]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingBottom: edgeDepth },
  face: {
    borderRadius: radius.m,
    borderWidth: borderWidth.thin,
    padding: spacing.l,
    gap: spacing.m,
  },
});
