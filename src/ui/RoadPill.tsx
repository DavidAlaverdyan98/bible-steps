import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable3D } from './Pressable3D';
import { useRoadColors } from './theme';
import { borderWidth, edgeDepth, radius, sizes, spacing } from './tokens';

export type RoadPillProps = {
  children: ReactNode;
  /** Read in place of the pill's text. */
  accessibilityLabel: string;
  /** A pill that does something is a button; without `onPress` it is read as text. */
  onPress?: () => void;
};

/** S05: a chunky rounded pill that sits on the road scene (course, streak). */
export function RoadPill({ children, accessibilityLabel, onPress }: RoadPillProps) {
  const c = useRoadColors();
  if (onPress)
    return (
      <Pressable3D
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        faceColor={c.panel}
        edgeColor={c.pillEdge}
        borderColor={c.border}
        radius={radius.round}
        faceStyle={styles.face}
        style={styles.shrink}
      >
        {children}
      </Pressable3D>
    );
  // The same chunky edge as the pressable pill, so both pills line up.
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      style={styles.still}
    >
      <View style={[StyleSheet.absoluteFill, styles.edge, { backgroundColor: c.pillEdge }]} />
      <View
        style={[styles.face, styles.stillFace, { borderColor: c.border, backgroundColor: c.panel }]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  face: {
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  still: { paddingBottom: edgeDepth },
  edge: { top: edgeDepth, borderRadius: radius.round },
  stillFace: {
    borderRadius: radius.round,
    borderWidth: borderWidth.thin,
  },
});
