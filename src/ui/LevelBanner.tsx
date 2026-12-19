import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';


import { Text } from './Text';
import { borderWidth, radius, roadColors as c, spacing } from './tokens';

export type LevelBannerProps = { level: number; title: string; lit: number };

export function LevelBanner({ level, title, lit }: LevelBannerProps) {
  const { t } = useTranslation();
  const label = t('ui.level', { number: level });
  return (
    <View style={styles.night}>
      <View style={styles.banner}>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${label} · ${title}`}
          style={styles.title}
        >
          <Text variant="caption" color={{ value: c.muted }}>
            {label}
          </Text>
          <Text variant="button" color={{ value: c.text }}>
            {title}
          </Text>
        </View>
        <Text variant="label" color={{ value: c.gold }}>
          {t('path.lit', { count: lit })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  night: {
    backgroundColor: c.sky,
    paddingHorizontal: spacing.l,
    paddingTop: spacing.l,
    alignSelf: 'stretch',
  },
  banner: {
    borderRadius: radius.m,
    borderWidth: borderWidth.thin,
    borderColor: c.border,
    backgroundColor: c.panel,
    padding: spacing.m,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.s,
  },
  title: { flexGrow: 1, flexBasis: '55%' },
});
