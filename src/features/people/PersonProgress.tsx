import Ionicons from '@expo/vector-icons/Ionicons';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { PersonView } from '@/state/people';
import { ProgressBar } from '@/ui/ProgressBar';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

/** D98: "3 of 16" with a bar, "Finished" with a full bar, or "downloads when you're online". */
export function personProgressLabel(
  view: Pick<PersonView, 'done' | 'person' | 'finished' | 'onPhone'>,
  t: TFunction,
): string {
  if (!view.onPhone) return t('people.notDownloaded');
  const counts = t('people.progressLabel', { count: view.done, total: view.person.lessons.length });
  return view.finished ? `${t('people.finished')}. ${counts}` : counts;
}

export function PersonProgress({ view }: { view: PersonView }) {
  const { t } = useTranslation();
  const { colors, road } = useTheme();
  const muted = { value: road.muted };
  if (!view.onPhone) {
    return (
      <Text variant="caption" color={muted}>
        {t('people.notDownloaded')}
      </Text>
    );
  }
  const total = view.person.lessons.length;
  return (
    <View style={styles.row}>
      <View style={styles.bar}>
        <ProgressBar
          done={view.done}
          total={total}
          height={spacing.s}
          colors={{ fill: colors.success, track: road.barTrack }}
        />
      </View>
      {view.finished ? (
        <View style={styles.finished}>
          <Ionicons name="checkmark-circle" size={sizes.icon} color={colors.success} />
          <Text variant="caption" color="successText">
            {t('people.finished')}
          </Text>
        </View>
      ) : (
        <Text variant="caption" color={muted}>
          {t('people.progress', { count: view.done, total })}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  bar: { flexGrow: 1, flexBasis: sizes.courseTextMin / 2 },
  finished: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
