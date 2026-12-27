import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { LevelBanner } from '@/ui/LevelBanner';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { motion, spacing } from '@/ui/tokens';

import { Sunrise } from './RoadArtwork';
import { RoadStrip } from './RoadPieces';
import type { RoadHeading } from './roadRows';

const rise = FadeInDown.duration(motion.progress);

export function RoadLevel({
  row,
  marker = true,
  rising = false,
  above = false,
}: {
  row: RoadHeading;
  marker?: boolean;
  rising?: boolean;
  /** A lamp row sits right above (its ground melts into the sky here). */
  above?: boolean;
}) {
  const { t } = useTranslation();
  const c = useRoadColors();
  return (
    <View style={[styles.level, !marker && styles.between, { backgroundColor: c.sky }]}>
      {/* Between two levels the road doesn't stop: it runs behind the card (S05). */}
      {/* With no lamp above (the next level is still downloading) it starts behind the card. */}
      {marker ? null : <RoadStrip lit={row.complete} ground={above} top={above ? 0 : spacing.xl} />}
      <LevelBanner level={row.level} title={row.title} lit={row.lit} total={row.total} />
      {!marker ? null : row.waiting ? (
        <Text align="center" style={styles.note} color={{ value: c.muted }}>
          {t('path.notDownloaded')}
        </Text>
      ) : (
        <>
          <Text align="center" variant="label" color={{ value: c.gold }} style={styles.next}>
            {row.next
              ? t('ui.level', { number: row.next })
              : t('path.finish', { number: row.level })}
          </Text>
          {rising ? (
            <Animated.View entering={rise}>
              <Sunrise lit />
            </Animated.View>
          ) : (
            <Sunrise lit={row.complete} />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  level: { alignItems: 'center', gap: spacing.xs },
  note: { padding: spacing.l },
  // Room under the card, where the road shows on its way to the level below.
  between: { paddingBottom: spacing.l },
  // Clear space between the card and "Level 2" above the sunrise.
  next: { marginTop: spacing.m },
});
