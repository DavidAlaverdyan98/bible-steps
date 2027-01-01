import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PersonLesson } from '@/state/people';
import { Badge } from '@/ui/Badge';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

const STATE_ICON = {
  done: 'checkmark-circle',
  open: 'play-circle',
  locked: 'lock-closed',
  paid: 'lock-closed',
  downloading: 'cloud-download-outline',
} as const;
const STATE_LABEL = {
  done: 'people.lessonDone',
  open: 'people.lessonOpen',
  locked: 'people.lessonLocked',
  paid: 'people.lessonPaid',
  downloading: 'people.lessonDownloading',
} as const;
const STATE_HINT = {
  done: undefined,
  open: undefined,
  locked: 'people.lockedHint',
  paid: 'people.paidHint',
  downloading: 'people.downloadingHint',
} as const;

/**
 * D98: one lesson on a person's page: done, open or locked, its passage in words and "Read in the
 * Bible" (never a reference, R14). Done lessons can be repeated (D9). D108: a paid lesson shows
 * its title with a lock and opens the plans; while its pack downloads it waits.
 */
export const PersonLessonRow = memo(function PersonLessonRow({
  lesson,
  next,
  onOpen,
  onRead,
}: {
  lesson: PersonLesson;
  /** The first open lesson not done yet. */
  next: boolean;
  onOpen: () => void;
  onRead: () => void;
}) {
  const { t } = useTranslation();
  const { colors, road } = useTheme();
  const { state } = lesson;
  const iconColor =
    state === 'done' ? colors.success : state === 'open' ? colors.primary : road.muted;
  const muted = { value: road.muted };
  const title = lesson.title;
  const label = t(STATE_LABEL[state], { title });
  const hintKey = STATE_HINT[state];
  const hint = hintKey ? t(hintKey) : undefined;
  // A lesson that opens nothing yet: not yet reached, or still downloading.
  const waiting = state === 'locked' || state === 'downloading';
  return (
    <SceneCard style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={next ? `${label}. ${t('people.upNext')}` : label}
        accessibilityHint={hint}
        accessibilityState={{ disabled: waiting }}
        disabled={waiting}
        onPress={onOpen}
        style={styles.row}
      >
        <Ionicons name={STATE_ICON[state]} size={sizes.iconLarge} color={iconColor} />
        <View style={styles.text}>
          {next ? (
            <View style={styles.top}>
              <Badge label={t('people.upNext')} tone="info" />
            </View>
          ) : null}
          <Text variant="label">{title}</Text>
          <Text variant="caption" color={muted}>
            {lesson.passageLabel}
          </Text>
          {hint ? (
            <Text variant="caption" color={muted}>
              {hint}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('people.readLabel', { passage: lesson.passageLabel })}
        onPress={onRead}
        style={styles.read}
      >
        <Ionicons
          name="book-outline"
          size={sizes.icon}
          color={colors.primaryText}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <Text variant="label" color="primaryText" style={styles.readText}>
          {t('people.read')}
        </Text>
      </Pressable>
    </SceneCard>
  );
});

const styles = StyleSheet.create({
  card: { padding: spacing.m, gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.m, alignItems: 'flex-start' },
  text: { flex: 1, gap: spacing.xs },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.s },
  read: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    minHeight: sizes.touchTarget,
    paddingLeft: sizes.iconLarge + spacing.m,
  },
  readText: { flexShrink: 1 },
});
