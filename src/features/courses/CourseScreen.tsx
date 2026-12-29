import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { env } from '@/config/env';
import { emptyCourseMessage, getCourses } from '@/content/loader';
import { useContentLanguage, useLessonStates, type LessonWithState } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { CoursePath } from '../home/CoursePath';
import { StoneSheet } from '../home/StoneSheet';
import { useCourseActions } from './useCourseActions';

export type CourseScreenProps = {
  courseId: string;
  onOpenLesson: (lessonId: string) => void;
  onBack: () => void;
};

/** S05 for one course (R4): Continue and the path. A course not in my courses offers Add (R2). */
export function CourseScreen({ courseId, onOpenLesson, onBack }: CourseScreenProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const courses = getCourses();
  const course = courses.ok ? courses.value.find((c) => c.id === courseId) : undefined;
  const active = useSettings((s) =>
    s.activeCourses.some((c) => c.courseId === courseId && c.active),
  );
  const actions = useCourseActions();
  const lessons = useLessonStates(course ? courseId : null);
  const [stone, setStone] = useState<LessonWithState | null>(null);
  const next = lessons.find((l) => l.state === 'current')?.entry.lesson;

  const back = <IconButton icon="arrow-back" label={t('courses.back')} onPress={onBack} />;
  if (!course) {
    return (
      <Screen>
        {back}
        <EmptyState line={t('courses.notFound')} mood="thinking" />
      </Screen>
    );
  }
  const open = (lessonId: string) => {
    setStone(null);
    // R3: every course is open; starting one of its lessons adds it to my courses.
    if (!active) actions.add(courseId);
    onOpenLesson(lessonId);
  };
  return (
    <>
      <Screen fullBleed>
        <View style={styles.top}>
          {back}
          <Text variant="title" style={styles.title}>
            {course.title[lang]}
          </Text>
        </View>
        <CoursePath
          key={courseId}
          course={course}
          lang={lang}
          lessons={lessons}
          onStone={setStone}
          onOpen={open}
          header={
            <>
              {!active ? (
                <Button
                  label={t('courses.addThis')}
                  onPress={() => actions.add(courseId)}
                  fullWidth
                />
              ) : next ? (
                <Button
                  label={t('home.continue', { title: next.title })}
                  onPress={() => open(next.id)}
                  fullWidth
                />
              ) : (
                <Card>
                  <Text align="center">
                    {t(
                      lessons.length === 0
                        ? emptyCourseMessage(courseId, lang, env.contentChannel)
                        : 'home.allDone',
                    )}
                  </Text>
                </Card>
              )}
            </>
          }
        />
      </Screen>
      <StoneSheet stone={stone} onStart={open} onClose={() => setStone(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  top: {
    paddingHorizontal: spacing.l,
    paddingTop: spacing.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  title: { flex: 1 },
});
