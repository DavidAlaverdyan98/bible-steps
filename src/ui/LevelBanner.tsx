import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ProgressBar } from './ProgressBar';
import { Text } from './Text';
import { useRoadColors } from './theme';
import { borderWidth, radius, roadSizes, spacing } from './tokens';

export type LevelBannerProps = { level: number; title: string; lit: number; total: number };

/** S05: the level card over the scene: number, title, lamps lit and a gold bar (R14). */
export function LevelBanner({ level, title, lit, total }: LevelBannerProps) {
  const { t } = useTranslation();
  const c = useRoadColors();
  const label = t('ui.level', { number: level });
  // No background of its own: the road row behind it shows the sky and the road.
  return (
    <View style={styles.scene}>
      <View style={[styles.card, { borderColor: c.border, backgroundColor: c.glass }]}>
        <View style={styles.top}>
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={`${label} · ${title}`}
            style={styles.title}
          >
            <Text variant="caption" color={{ value: c.muted }} style={styles.caps}>
              {label}
            </Text>
            <Text variant="button" color={{ value: c.text }}>
              {title}
            </Text>
          </View>
          <Text variant="label" color={{ value: c.gold }}>
            {total > 0 ? t('path.litOf', { count: lit, total }) : t('path.lit', { count: lit })}
          </Text>
        </View>
        {total > 0 ? (
          // The words above already say it; the bar is only a picture of them.
          <View
            style={styles.bar}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <ProgressBar
              done={lit}
              total={total}
              height={roadSizes.bar}
              colors={{ fill: c.barFill, track: c.barTrack }}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    paddingHorizontal: spacing.l,
    paddingTop: spacing.l,
    alignSelf: 'stretch',
  },
  card: {
    borderRadius: radius.m,
    borderWidth: borderWidth.thin,
    padding: spacing.l,
    gap: spacing.m,
  },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.s,
  },
  title: { flexGrow: 1, flexBasis: '55%' },
  caps: { textTransform: 'uppercase', letterSpacing: 1 },
  bar: { flexDirection: 'row' },
});
