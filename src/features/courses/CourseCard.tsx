import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Pressable3D } from '@/ui/Pressable3D';
import { ProgressBar } from '@/ui/ProgressBar';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { courseColorId, radius, sizes, spacing } from '@/ui/tokens';

import { CourseIcon } from './CourseIcon';

export type CourseCardProps = {
  id: string;
  title: string;
  description: string;
  levels: number;
  total: number;
  /** Every lesson exists in every app language (D99): the card says so. */
  allLanguages: boolean;
  /** With no lessons: "not ready in this language" or "coming soon" (D99). */
  emptyMessage?: 'home.notInLanguage' | 'home.noLessons';
  /** R5: still present after removal. */
  progress?: { level: number; done: number };
  learning: boolean;
  /** D106: the button, or a tap anywhere on the card: Home with this course (added first if needed). */
  onAction: () => void;
  /** Enrolled courses offer Continue and Remove. All others offer Add. */
  onRemove?: () => void;
};

export function CourseCard({
  id,
  title,
  description,
  levels,
  total,
  allLanguages,
  emptyMessage = 'home.noLessons',
  progress,
  learning,
  onAction,
  onRemove,
}: CourseCardProps) {
  const { t } = useTranslation();
  const { course, road } = useTheme();
  const colorId = courseColorId(id);
  const color = course(colorId);
  const muted = { value: road.muted };
  return (
    <SceneCard style={styles.card}>
      <View style={[styles.stripe, { backgroundColor: color.fill }]} />
      {/* D106: the whole card opens Home too. Screen readers use the button below instead, so this
          area is not a second button for them. */}
      <Pressable
        onPress={onAction}
        accessible={false}
        style={styles.body}
        testID={`course-card-${id}`}
      >
        <View style={styles.intro}>
          <CourseIcon id={colorId} />
          <View style={styles.text}>
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={learning ? t('courses.learningLabel', { course: title }) : title}
              style={styles.row}
            >
              <Text variant="button" style={styles.wrap}>
                {title}
              </Text>
              {learning && (
                <View style={[styles.badge, { backgroundColor: road.tabPill }]}>
                  <Ionicons name="flame" size={spacing.m} color={road.streak} />
                  <Text
                    variant="caption"
                    color={{ value: road.tabActive }}
                    style={styles.badgeText}
                  >
                    {t('courses.learning')}
                  </Text>
                </View>
              )}
            </View>
            <Text variant="caption" color={muted}>
              {description}
            </Text>
          </View>
        </View>
        {progress ? (
          <View style={styles.progress}>
            <View style={styles.row}>
              <Text variant="caption" color={muted}>
                {t('ui.level', { number: progress.level })}
              </Text>
              <Text variant="caption" color={muted}>
                {t('path.litOf', { count: progress.done, total })}
              </Text>
            </View>
            <View
              style={styles.bar}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <ProgressBar
                done={progress.done}
                total={total}
                height={spacing.s}
                colors={{ fill: color.fill, track: road.barTrack }}
              />
            </View>
          </View>
        ) : (
          <Text variant="caption" color={muted}>
            {[
              t('courses.levels', { count: levels }),
              total ? t('onboarding.lessonCount', { count: total }) : t(emptyMessage),
              total && allLanguages ? t('courses.languages') : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        )}
      </Pressable>
      <View style={styles.row}>
        <Pressable3D
          accessibilityRole="button"
          accessibilityLabel={t(onRemove ? 'courses.continueLabel' : 'courses.addLabel', {
            course: title,
          })}
          onPress={onAction}
          faceColor={onRemove ? color.action : road.panel}
          edgeColor={onRemove ? color.actionEdge : color.action}
          borderColor={onRemove ? undefined : color.action}
          radius={radius.m}
          faceStyle={styles.action}
          style={styles.wrap}
        >
          <Text
            variant="label"
            align="center"
            color={{ value: onRemove ? color.label : color.action }}
          >
            {onRemove ? t('courses.continue') : t('courses.addCourse')}
          </Text>
        </Pressable3D>
        {onRemove && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('courses.removeLabel', { course: title })}
            accessibilityHint={t('courses.removeHint')}
            onPress={onRemove}
            style={styles.remove}
          >
            <Ionicons name="remove-circle-outline" size={sizes.icon} color={road.muted} />
          </Pressable>
        )}
      </View>
    </SceneCard>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    padding: spacing.m,
    paddingBottom: spacing.xs,
    paddingTop: spacing.xl,
    gap: spacing.s,
  },
  body: { gap: spacing.s },
  stripe: { position: 'absolute', top: 0, left: 0, right: 0, height: spacing.s },
  intro: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.m },
  text: { flexGrow: 1, flexBasis: sizes.courseTextMin, gap: spacing.xs },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.xs,
    alignItems: 'center',
  },
  wrap: { maxWidth: '100%' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.round,
    paddingHorizontal: spacing.s,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
    maxWidth: '100%',
  },
  badgeText: { fontSize: sizes.courseBadge, textTransform: 'uppercase', flexShrink: 1 },
  progress: { gap: spacing.xs },
  bar: { flexDirection: 'row' },
  action: {
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.s,
    justifyContent: 'center',
  },
  remove: {
    width: sizes.touchTarget,
    height: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
