import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Hero } from '@/ui/hero/Hero';
import type { LampStyleId } from '@/ui/hero/lampStyles';
import { Pressable3D } from '@/ui/Pressable3D';
import { Text } from '@/ui/Text';
import { useRoadColors, useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

export type LampCardProps = {
  lampId: LampStyleId;
  name: string;
  /** "Always yours", "Month 1", "New this month". Replaced by "In use" on the chosen lamp. */
  note: string;
  inUse: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

/** One collected lamp on My lamps: the hero in that style, its name, and a radio for "In use". */
export function LampCard({ lampId, name, note, inUse, onPress, style }: LampCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const road = useRoadColors();
  const status = inUse ? t('support.inUse') : note;
  return (
    <Pressable3D
      accessibilityRole="radio"
      accessibilityLabel={`${name}, ${status}`}
      accessibilityState={{ checked: inUse }}
      onPress={onPress}
      faceColor={inUse ? colors.primarySoft : road.panel}
      edgeColor={inUse ? colors.primaryEdge : road.pillEdge}
      borderColor={inUse ? colors.primary : road.border}
      radius={radius.m}
      style={style}
      faceStyle={styles.face}
    >
      <Hero mood="idle" size="m" lampStyle={lampId} showStreakGrowth={false} />
      <Text variant="label" align="center">
        {name}
      </Text>
      <Text variant="caption" color={inUse ? 'primaryText' : 'textMuted'} align="center">
        {status}
      </Text>
    </Pressable3D>
  );
}

/** The dashed "Next lamp" tile: a mystery lamp and when it arrives, or when support ends. */
export function NextLampTile({
  title,
  when,
  style,
}: {
  title: string;
  when: string;
  style?: StyleProp<ViewStyle>;
}) {
  const road = useRoadColors();
  return (
    <View
      accessible
      accessibilityLabel={`${title}, ${when}`}
      style={[styles.face, styles.dashed, { borderColor: road.trailEdge }, style]}
    >
      <View style={[styles.mystery, { backgroundColor: road.cold }]}>
        <Text variant="title" color={{ value: road.coldBase }}>
          ?
        </Text>
      </View>
      <Text variant="label" align="center">
        {title}
      </Text>
      <Text variant="caption" color="textMuted" align="center">
        {when}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: 'center', gap: spacing.xs, padding: spacing.m },
  dashed: { borderWidth: borderWidth.thin, borderStyle: 'dashed', borderRadius: radius.m },
  mystery: {
    width: sizes.hero.road,
    height: sizes.hero.road,
    borderRadius: radius.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
