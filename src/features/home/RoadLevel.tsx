import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Lang } from '@/domain/types.ts';
import { LevelBanner } from '@/ui/LevelBanner';
import { Text } from '@/ui/Text';
import { roadColors as c, spacing } from '@/ui/tokens';

import { Sunrise } from './RoadArtwork';
import type { RoadHeading } from './roadRows';

export function RoadLevel({ row, lang }: { row: RoadHeading; lang: Lang }) {
  const { t } = useTranslation();
  return (
    <View style={styles.level}>
      <LevelBanner level={row.level} title={row.title} lit={row.lit} lang={lang} />
      {row.waiting ? (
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
          <Sunrise lit={row.complete} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  level: { alignItems: 'center', backgroundColor: c.sky, gap: spacing.xs },
  note: { padding: spacing.l },
});
