import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ContentLanguage } from '@/content/schema';
import type { MomentResult } from '@/lib/moments';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Hero } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

import { useLevelInfo } from './completion';

export type LevelCompleteProps = {
  courseId: string;
  courseTitle: string;
  level: number;
  nextLevel: number | null;
  lang: ContentLanguage;
  moment: MomentResult;
  onContinue: () => void;
};

/** S16, level: a calm "Level N complete" and what the next level is about (D67). */
export function LevelComplete(props: LevelCompleteProps) {
  const { courseId, courseTitle, level, nextLevel, lang, moment, onContinue } = props;
  const { t } = useTranslation();
  const { colors } = useTheme();
  const done = useLevelInfo(courseId, level, lang);
  const next = useLevelInfo(courseId, nextLevel, lang);

  return (
    <Screen scroll footer={<Button label={t('common.continue')} onPress={onContinue} fullWidth />}>
      <View style={styles.center}>
        <Hero
          mood={moment.mood}
          size="l"
          say={moment.line ? t(moment.line.key, moment.line.values ?? {}) : undefined}
        />
        <Ionicons
          name="checkmark-circle"
          size={sizes.icon * 2}
          color={colors.successText}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <Text variant="title" align="center">
          {t('milestone.levelTitle', { number: level })}
        </Text>
        <Text color="textMuted" align="center">
          {done ? t('milestone.levelOf', { course: courseTitle, level: done.title }) : courseTitle}
        </Text>
      </View>
      {next && nextLevel !== null ? (
        <Card>
          <View style={styles.next}>
            <Text variant="heading" accessibilityRole="header">
              {t('milestone.nextLevel', { number: nextLevel, title: next.title })}
            </Text>
            {next.about ? <Text>{next.about}</Text> : null}
            {next.onPhone ? null : <Text color="textMuted">{t('path.notDownloaded')}</Text>}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.m },
  next: { gap: spacing.s },
});
