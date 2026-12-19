import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { LevelBanner } from '@/ui/LevelBanner';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { motion, spacing } from '@/ui/tokens';

import { Sunrise } from './RoadArtwork';
import type { RoadHeading } from './roadRows';

const rise = FadeInDown.duration(motion.progress);

export function RoadLevel({
  row,
  marker = true,
  rising = false,
}: {
  row: RoadHeading;
  marker?: boolean;
  rising?: boolean;
}) {
  const { t } = useTranslation();
  const c = useRoadColors();
  return (
    <View style={[styles.level, { backgroundColor: c.sky }]}>
      <LevelBanner level={row.level} title={row.title} lit={row.lit} total={row.total} />
      {!marker ? null : row.waiting ? (
        <Text align="center" style={styles.note} color={{ value: c.muted }}>
          {t('path.notDownloaded')}
        </Text>
      ) : (
        <>
          <Text align="center" variant="label" color={{ value: c.gold }}>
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
});
