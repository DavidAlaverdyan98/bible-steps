import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatNumber } from '@/i18n/format';
import type { MeTotals } from '@/state/me';
import { useContentLanguage } from '@/state/selectors';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { sizes, spacing } from '@/ui/tokens';

function Tile({ value, word, label }: { value: string; word: string; label: string }) {
  return (
    <View style={styles.tile} accessible accessibilityRole="text" accessibilityLabel={label}>
      <SceneCard style={styles.face}>
        <Text variant="heading">{value}</Text>
        <Text variant="caption" color="textMuted">
          {word}
        </Text>
      </SceneCard>
    </View>
  );
}

/** S10, D86: lessons finished, minutes of learning and the best streak, for all time. */
export function StatTiles({ totals }: { totals: MeTotals }) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const n = (value: number) => formatNumber(value, lang);
  return (
    <View style={styles.row}>
      <Tile
        value={n(totals.lessons)}
        word={t('me.statLessons', { count: totals.lessons })}
        label={t('me.statLessonsLabel', { count: totals.lessons })}
      />
      {totals.minutes === null ? (
        <Tile
          value="–"
          word={t('me.statMinutes', { count: 2 })}
          label={t('me.statMinutesUnknown')}
        />
      ) : (
        <Tile
          value={n(totals.minutes)}
          word={t('me.statMinutes', { count: totals.minutes })}
          label={t('me.statMinutesLabel', { count: totals.minutes })}
        />
      )}
      <Tile
        value={n(totals.bestStreak)}
        word={t('me.statBest')}
        label={t('me.statBestLabel', { count: totals.bestStreak })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Three across; at large text sizes they wrap instead of cutting the words.
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.m },
  tile: { flexGrow: 1, flexBasis: '28%', minWidth: sizes.touchTarget * 2 },
  face: { gap: spacing.xs / 2, padding: spacing.m },
});
