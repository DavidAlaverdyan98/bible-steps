import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatNumber } from '@/i18n/format';
import { useContentLanguage } from '@/state/selectors';
import { RoadPill } from '@/ui/RoadPill';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { roadSizes, sizes, spacing } from '@/ui/tokens';

export type RoadTopProps = {
  /** The course shown, or null when none is chosen yet. */
  course: { title: string; color: string } | null;
  streak: number;
  onSwitchCourse: () => void;
};

/** S05: no header bar; the course and streak pills sit on the scene (R9, R10). */
export function RoadTop({ course, streak, onSwitchCourse }: RoadTopProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const c = useRoadColors();
  return (
    <View style={styles.top}>
      {course ? (
        <RoadPill
          accessibilityLabel={t('home.switchCourse', { course: course.title })}
          onPress={onSwitchCourse}
        >
          <View style={[styles.dot, { backgroundColor: course.color }]} />
          <Text variant="label" color={{ value: c.text }} style={styles.shrink}>
            {course.title}
          </Text>
          <Ionicons name="chevron-down" size={sizes.icon} color={c.text} />
        </RoadPill>
      ) : (
        <View />
      )}
      <RoadPill accessibilityLabel={t('ui.streak', { count: streak })}>
        <Ionicons name="flame" size={sizes.icon} color={c.streak} />
        <Text variant="heading" color={{ value: c.streak }}>
          {formatNumber(streak, lang)}
        </Text>
      </RoadPill>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    paddingHorizontal: spacing.l,
    paddingTop: spacing.s,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.s,
  },
  dot: { width: roadSizes.dot, height: roadSizes.dot, borderRadius: roadSizes.dot / 2 },
  shrink: { flexShrink: 1 },
});
