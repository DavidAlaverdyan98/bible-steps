import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ContentLanguage } from '@/content/schema';
import type { MomentResult } from '@/lib/moments';
import { Card } from '@/ui/Card';
import { HeroSheet } from '@/ui/HeroSheet';
import { MilestoneStone } from '@/ui/PathStone';
import { Text } from '@/ui/Text';
import { courseColorId, spacing } from '@/ui/tokens';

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

/** S16, level: the milestone stone lights up, the hero cheers, and the next level is introduced (D67). */
export function LevelComplete(props: LevelCompleteProps) {
  const { courseId, courseTitle, level, nextLevel, lang, moment, onContinue } = props;
  const { t } = useTranslation();
  const done = useLevelInfo(courseId, level, lang);
  const next = useLevelInfo(courseId, nextLevel, lang);

  return (
    <HeroSheet
      screen
      visible
      variant="celebration"
      title={t('milestone.levelTitle', { number: level })}
      line={moment.line ? t(moment.line.key, moment.line.values ?? {}) : undefined}
      onRequestClose={onContinue}
      primary={{ label: t('common.continue'), onPress: onContinue }}
    >
      <View style={styles.center}>
        <MilestoneStone courseId={courseColorId(courseId)} />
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
    </HeroSheet>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.m },
  next: { gap: spacing.s },
});
