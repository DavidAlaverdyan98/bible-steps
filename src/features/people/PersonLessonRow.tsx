import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PersonLesson } from '@/state/peopleModel';
import { Badge } from '@/ui/Badge';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { courseColorId, sizes, spacing } from '@/ui/tokens';

const STATE_ICON = {
  done: 'checkmark-circle',
  open: 'play-circle',
  locked: 'lock-closed',
} as const;

/**
 * D96: one lesson on a person's page: done, open or locked, its course, its passage in words and
 * "Read in the Bible" (never a reference, R14). A lesson not downloaded yet says so (R22).
 */
export function PersonLessonRow({
  lesson,
  courseTitle,
  next,
  onOpen,
  onRead,
}: {
  lesson: PersonLesson;
  courseTitle: string;
  /** The first open lesson not done yet. */
  next: boolean;
  onOpen: () => void;
  onRead: () => void;
}) {
  const { t } = useTranslation();
  const { colors, road, course } = useTheme();
  const tint = course(courseColorId(lesson.courseId)).action;
  const { entry, state } = lesson;
  const iconColor =
    state === 'done' ? colors.success : state === 'open' ? colors.primary : road.muted;
  const muted = { value: road.muted };
  const status = (
    <Ionicons
      name={entry ? STATE_ICON[state] : 'cloud-download-outline'}
      size={sizes.iconLarge}
      color={entry ? iconColor : road.muted}
    />
  );
  if (!entry) {
    return (
      <SceneCard style={styles.card}>
        <View
          accessible
          accessibilityLabel={`${t('people.lessonComing', { course: courseTitle })}. ${t('people.notDownloaded')}`}
          style={styles.row}
        >
          {status}
          <View style={styles.text}>
            <Text variant="caption" color={{ value: tint }}>
              {courseTitle}
            </Text>
            <Text color={muted}>{t('people.notDownloaded')}</Text>
          </View>
        </View>
      </SceneCard>
    );
  }
  const title = entry.lesson.title;
  const label = t(
    state === 'done'
      ? 'people.lessonDone'
      : state === 'open'
        ? 'people.lessonOpen'
        : 'people.lessonLocked',
    { title, course: courseTitle },
  );
  return (
    <SceneCard style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={next ? `${label}. ${t('people.upNext')}` : label}
        accessibilityHint={state === 'locked' ? t('people.lockedHint') : undefined}
        accessibilityState={{ disabled: state === 'locked' }}
        disabled={state === 'locked'}
        onPress={onOpen}
        style={styles.row}
      >
        {status}
        <View style={styles.text}>
          <View style={styles.top}>
            <Text variant="caption" color={{ value: tint }}>
              {courseTitle}
            </Text>
            {next ? <Badge label={t('people.upNext')} tone="info" /> : null}
          </View>
          <Text variant="label">{title}</Text>
          <Text variant="caption" color={muted}>
            {entry.lesson.passageLabel}
          </Text>
          {state === 'locked' ? (
            <Text variant="caption" color={muted}>
              {t('people.lockedHint')}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('people.readLabel', { passage: entry.lesson.passageLabel })}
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
}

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
