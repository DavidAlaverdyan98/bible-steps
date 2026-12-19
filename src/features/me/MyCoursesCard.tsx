import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CourseProgress } from '@/state/me';
import { ProgressBar } from '@/ui/ProgressBar';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { courseColorId, roadSizes, spacing } from '@/ui/tokens';

/** S10 (R4): each active course with its colour, "7 / 15" and a progress bar. */
export function MyCoursesCard({ courses }: { courses: CourseProgress[] }) {
  const { t } = useTranslation();
  const { course: colorsOf, road } = useTheme();
  if (courses.length === 0) return null;
  return (
    <SceneCard>
      <Text variant="label" color="textMuted" accessibilityRole="header" style={styles.caps}>
        {t('me.myCourses')}
      </Text>
      {courses.map((c) => {
        const color = colorsOf(courseColorId(c.courseId)).fill;
        const label = t('me.courseLabel', { course: c.title, done: c.done, total: c.total });
        return (
          <View key={c.courseId} style={styles.course}>
            <View accessible accessibilityRole="text" accessibilityLabel={label} style={styles.top}>
              <View style={[styles.dot, { backgroundColor: color }]} />
              <Text variant="label" style={styles.title}>
                {c.title}
              </Text>
              <Text variant="label">{t('me.courseValue', { done: c.done, total: c.total })}</Text>
            </View>
            {/* The words above say it; the bar is only their picture. */}
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={styles.bar}>
                <ProgressBar
                  done={c.done}
                  total={c.total}
                  height={roadSizes.bar}
                  colors={{ fill: color, track: road.barTrack }}
                />
              </View>
            </View>
          </View>
        );
      })}
    </SceneCard>
  );
}

const styles = StyleSheet.create({
  caps: { textTransform: 'uppercase', letterSpacing: 1 },
  course: { gap: spacing.s },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  dot: { width: roadSizes.dot, height: roadSizes.dot, borderRadius: roadSizes.dot / 2 },
  title: { flex: 1 },
  bar: { flexDirection: 'row' },
});
