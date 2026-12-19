import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { readerUrl } from '@/config/reader';
import type { Lang } from '@/domain/types.ts';
import { log } from '@/lib/log';

import { Text } from './Text';
import { borderWidth, radius, roadColors as c, sizes, spacing } from './tokens';

export type LevelBannerProps = { level: number; title: string; lit: number; lang: Lang };

/** The reference only belongs in the external URL, as on S06 (R14, D25). */
export function LevelBanner({ level, title, lit, lang }: LevelBannerProps) {
  const { t } = useTranslation();
  const label = t('ui.level', { number: level });
  const open = () => {
    const url = readerUrl({ book: 'PSA', chapter: 119, verses: '105' }, lang);
    WebBrowser.openBrowserAsync(url).catch(() => log.warn('The reader could not be opened'));
  };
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
      <View style={styles.line}>
        <Text align="center" variant="caption" color={{ value: c.muted }}>
          {t('path.line')}
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('path.psalm')}
          onPress={open}
          style={styles.link}
        >
          <Text variant="label" color={{ value: c.gold }} style={styles.underline}>
            {t('path.psalm')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  night: {
    backgroundColor: c.sky,
    paddingHorizontal: spacing.l,
    paddingTop: spacing.l,
    gap: spacing.xs,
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
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: spacing.s,
  },
  link: {
    minWidth: sizes.touchTarget,
    minHeight: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  underline: { textDecorationLine: 'underline' },
});
