import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { edgeDepth, radius, spacing, type CourseColorId } from './tokens';

export type LevelBannerProps = { courseId: CourseColorId; level: number; title: string };

/** "Level 1 · The life of Jesus" in the course colour. */
export function LevelBanner({ courseId, level, title }: LevelBannerProps) {
  const { t } = useTranslation();
  const course = useTheme().course(courseId);
  return (
    <View style={[styles.banner, { backgroundColor: course.fill, borderBottomColor: course.edge }]}>
      <Text variant="heading" accessibilityRole="header" color={{ value: course.label }}>
        {`${t('ui.level', { number: level })} · ${title}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: radius.m,
    borderBottomWidth: edgeDepth,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
  },
});
