import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Course } from '@/content/schema';
import { useContentLanguage, useLessonStates } from '@/state/selectors';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ProgressBar } from '@/ui/ProgressBar';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { courseColorId, radius, sizes, spacing } from '@/ui/tokens';

export type CourseCardProps = {
  course: Course;
  /** In my courses now. */
  active: boolean;
  /** Ever added: its progress is shown, also after it was removed (R5). */
  added: boolean;
  onAdd: () => void;
  onContinue: () => void;
  onRemove: () => void;
};

/** One course in the catalog (S14): title, description, levels, progress, and its actions. */
export function CourseCard({
  course,
  active,
  added,
  onAdd,
  onContinue,
  onRemove,
}: CourseCardProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const { course: colorsOf } = useTheme();
  const color = colorsOf(courseColorId(course.id));
  const lessons = useLessonStates(course.id);
  const done = lessons.filter((l) => l.state === 'done').length;
  const title = course.title[lang];
  return (
    <Card>
      <View style={styles.row}>
        <View
          style={[styles.icon, { backgroundColor: color.fill }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Ionicons name="book" size={sizes.icon} color={color.label} />
        </View>
        <View style={styles.text}>
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          <Text color="textMuted">{course.description[lang]}</Text>
          <Text variant="caption" color="textMuted">
            {t('courses.levels', { count: course.levels.length })}
          </Text>
        </View>
      </View>
      {added && lessons.length > 0 ? (
        <View style={styles.progress}>
          <ProgressBar done={done} total={lessons.length} courseId={courseColorId(course.id)} />
          <Text variant="caption" color="textMuted">
            {t('courses.progress', { done, total: lessons.length })}
          </Text>
        </View>
      ) : null}
      {active ? (
        <>
          <Button
            label={t('courses.continue')}
            spokenLabel={t('courses.continueLabel', { course: title })}
            onPress={onContinue}
            fullWidth
          />
          <Button
            label={t('courses.remove')}
            spokenLabel={t('courses.removeLabel', { course: title })}
            hint={t('courses.removeHint')}
            variant="ghost"
            onPress={onRemove}
            fullWidth
          />
        </>
      ) : (
        <Button
          label={t('courses.add')}
          spokenLabel={t('courses.addLabel', { course: title })}
          variant="secondary"
          onPress={onAdd}
          fullWidth
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.l, alignItems: 'flex-start' },
  icon: {
    width: sizes.touchTarget + spacing.l,
    height: sizes.touchTarget + spacing.l,
    borderRadius: radius.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: spacing.xs },
  progress: { gap: spacing.xs },
});
