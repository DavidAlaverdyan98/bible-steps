import Ionicons from '@expo/vector-icons/Ionicons';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { readerUrl } from '@/config/reader';
import type { LessonEntry } from '@/content/loader';
import { log } from '@/lib/log';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

export type LessonIntroProps = {
  entry: LessonEntry;
  /** D95: a locked lesson opened with "Show all levels" on; it saves nothing. */
  testMode?: boolean;
  onStart: () => void;
  onClose: () => void;
};

/** S06: what the lesson is about, the link to read the passage, and Start. Never a reference (R14). */
export function LessonIntro({ entry, testMode = false, onStart, onClose }: LessonIntroProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { lesson, isDraft, isFallbackLanguage } = entry;

  // D25: the in-app browser, so coming back to the lesson is one tap.
  const readPassage = () => {
    WebBrowser.openBrowserAsync(readerUrl(lesson.passageRef, lesson.lang)).catch(() =>
      log.warn('The reader could not be opened'),
    );
  };

  return (
    <Screen scroll footer={<Button label={t('lesson.start')} onPress={onStart} fullWidth />}>
      <IconButton icon="close" label={t('lesson.closeLesson')} onPress={onClose} />
      <View style={styles.badgeRow}>
        <View style={styles.badges}>
          {testMode ? <Badge label={t('ui.badge.testMode')} tone="info" /> : null}
          {isDraft ? <Badge label={t('ui.badge.draft')} /> : null}
          {isFallbackLanguage ? <Badge label={t('ui.badge.notTranslated')} tone="info" /> : null}
        </View>
        <Hero mood="reading" size="s" />
      </View>
      <Text variant="title">{lesson.title}</Text>
      <View style={styles.passage}>
        <Ionicons
          name="book-outline"
          size={sizes.icon}
          color={colors.textMuted}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <Text color="textMuted" style={styles.passageText}>
          {lesson.passageLabel}
        </Text>
      </View>
      <Button
        label={t('lesson.readPassage')}
        icon="book-outline"
        variant="secondary"
        onPress={readPassage}
        fullWidth
      />
      <Text>{lesson.summary}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badges: { flexDirection: 'row', gap: spacing.s, flexShrink: 1, flexWrap: 'wrap' },
  passage: { flexDirection: 'row', gap: spacing.s, alignItems: 'flex-start' },
  passageText: { flex: 1 },
});
