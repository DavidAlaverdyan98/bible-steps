import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { readerUrl } from '@/config/reader';
import { getCourses } from '@/content/loader';
import { log } from '@/lib/log';
import type { PersonView } from '@/state/peopleModel';
import { useContentLanguage } from '@/state/selectors';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { ProgressBar } from '@/ui/ProgressBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

import { PersonIcon } from './PersonIcon';
import { PersonLessonRow } from './PersonLessonRow';

export type PersonScreenProps = {
  view: PersonView | null;
  /** The other people this build shows, for the related links. */
  people: readonly PersonView[];
  onOpenLesson: (lessonId: string) => void;
  onOpenPerson: (personId: string) => void;
  onBack: () => void;
};

/**
 * D96: one person: logo, name and subtitle, their lessons in story order (done, open or locked,
 * with the course each comes from) and links to related people. Opening a lesson never adds its
 * course to my courses.
 */
export function PersonScreen({
  view,
  people,
  onOpenLesson,
  onOpenPerson,
  onBack,
}: PersonScreenProps) {
  const { t } = useTranslation();
  const { road, colors } = useTheme();
  const lang = useContentLanguage();
  const back = <IconButton icon="arrow-back" label={t('courses.back')} onPress={onBack} />;
  if (!view) {
    return (
      <Screen>
        {back}
        <EmptyState line={t('people.notFound')} mood="thinking" />
      </Screen>
    );
  }
  const { person, lessons, done } = view;
  const courses = getCourses();
  const courseTitle = (courseId: string) =>
    (courses.ok ? courses.value.find((c) => c.id === courseId)?.title[lang] : undefined) ?? '';
  const nextId = lessons.find((l) => l.state === 'open' && l.entry)?.lessonId;
  const related = person.related.flatMap((id) => people.find((p) => p.person.id === id) ?? []);
  const muted = { value: road.muted };
  return (
    <Screen scroll background={road.sky}>
      {back}
      <View style={styles.header}>
        <PersonIcon icon={person.icon} size={sizes.personTile.header} />
        <View style={styles.headerText}>
          <Text variant="title" accessibilityRole="header">
            {person.name[lang]}
          </Text>
          <Text color={muted}>{person.subtitle[lang]}</Text>
        </View>
      </View>
      <View
        accessible
        accessibilityLabel={t('people.progressLabel', { count: done, total: lessons.length })}
        style={styles.progress}
      >
        <View style={styles.bar}>
          <ProgressBar
            done={done}
            total={lessons.length}
            height={spacing.s}
            colors={{ fill: colors.success, track: road.barTrack }}
          />
        </View>
        <Text variant="caption" color={muted}>
          {t('people.progress', { count: done, total: lessons.length })}
        </Text>
      </View>
      <Text variant="label" accessibilityRole="header" color={muted} style={styles.caps}>
        {t('people.lessons')}
      </Text>
      {lessons.map((lesson) => (
        <PersonLessonRow
          key={lesson.lessonId}
          lesson={lesson}
          courseTitle={courseTitle(lesson.courseId)}
          next={lesson.lessonId === nextId}
          onOpen={() => onOpenLesson(lesson.lessonId)}
          onRead={() => {
            if (!lesson.entry) return;
            // D25: the in-app browser, so coming back is one tap.
            const { passageRef, lang: lessonLang } = lesson.entry.lesson;
            WebBrowser.openBrowserAsync(readerUrl(passageRef, lessonLang)).catch(() =>
              log.warn('The reader could not be opened'),
            );
          }}
        />
      ))}
      {related.length > 0 ? (
        <>
          <Text variant="label" accessibilityRole="header" color={muted} style={styles.caps}>
            {t('people.related')}
          </Text>
          <View style={styles.related}>
            {related.map(({ person: other }) => (
              <Pressable
                key={other.id}
                accessibilityRole="link"
                accessibilityLabel={t('people.relatedLabel', { name: other.name[lang] })}
                onPress={() => onOpenPerson(other.id)}
                style={[styles.chip, { backgroundColor: road.panel, borderColor: road.border }]}
              >
                <PersonIcon icon={other.icon} size={sizes.personTile.related} />
                <Text variant="label" style={styles.chipText}>
                  {other.name[lang]}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.l },
  headerText: { flexGrow: 1, flexBasis: sizes.courseTextMin, gap: spacing.xs },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  bar: { flexGrow: 1, flexBasis: sizes.courseTextMin / 2 },
  caps: { textTransform: 'uppercase' },
  related: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    minHeight: sizes.touchTarget,
    padding: spacing.xs,
    paddingRight: spacing.m,
    borderRadius: radius.round,
    borderWidth: borderWidth.thin,
    maxWidth: '100%',
  },
  chipText: { flexShrink: 1 },
});
