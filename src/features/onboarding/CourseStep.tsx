import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { env } from '@/config/env';
import { getCourses, getLessons } from '@/content/loader';
import { now } from '@/lib/clock';
import { useContentLanguage } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { OnboardingHeader } from './OnboardingHeader';

/** S02: one card per course; tapping one picks it and moves on (R1, R2). */
export function CourseStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const courses = getCourses();
  const choose = (courseId: string) => {
    useSettings.getState().addCourse(courseId, now().toISOString());
    onDone();
  };
  return (
    <Screen scroll>
      <OnboardingHeader step={1} onBack={onBack} />
      <Text variant="title">{t('onboarding.courseTitle')}</Text>
      {(courses.ok ? courses.value : []).map((course) => {
        const lessons = getLessons(course.id, lang, env.contentChannel);
        const count = t('onboarding.lessonCount', { count: lessons.ok ? lessons.value.length : 0 });
        return (
          <Card
            key={course.id}
            onPress={() => choose(course.id)}
            accessibilityLabel={`${course.title[lang]}. ${course.description[lang]} ${count}`}
          >
            <View style={styles.card}>
              <Text variant="heading">{course.title[lang]}</Text>
              <Text>{course.description[lang]}</Text>
              <Text variant="caption" color="textMuted">
                {count}
              </Text>
            </View>
          </Card>
        );
      })}
      {/* While the catalog has one course, say more are on their way (S02). */}
      {courses.ok && courses.value.length === 1 ? (
        <Text color="textMuted" align="center">
          {t('onboarding.moreCourses')}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.xs } });
