import * as WebBrowser from 'expo-web-browser';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ListRenderItemInfo,
} from 'react-native';

import { readerUrl } from '@/config/reader';
import { log } from '@/lib/log';
import type { PersonLesson, PersonView } from '@/state/people';
import { useContentLanguage } from '@/state/selectors';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

import { PersonIcon } from './PersonIcon';
import { PersonLessonRow } from './PersonLessonRow';
import { PersonProgress, personProgressLabel } from './PersonProgress';

export type PersonScreenProps = {
  view: PersonView | null;
  /** The other people this build shows, for the related links. */
  people: readonly PersonView[];
  onOpenLesson: (lessonId: string) => void;
  onOpenPerson: (personId: string) => void;
  onBack: () => void;
};

const keyOf = (lesson: PersonLesson) => lesson.lessonId;
const Separator = () => <View style={styles.separator} />;

/**
 * D98: one person: logo, name and subtitle, their lessons in story order (done, open or locked)
 * and links to related people. Uses FlatList so heroes with 60–75 lessons scroll smoothly. While
 * their pack downloads, the page says so (R22).
 */
export function PersonScreen({
  view,
  people,
  onOpenLesson,
  onOpenPerson,
  onBack,
}: PersonScreenProps) {
  const { t } = useTranslation();
  const { road } = useTheme();
  const lang = useContentLanguage();
  const { width } = useWindowDimensions();
  const padding = width >= sizes.tabletMinWidth ? sizes.screenPaddingTablet : sizes.screenPadding;
  const lessons = view?.lessons ?? [];
  const nextId = lessons.find((l) => l.state === 'open')?.lessonId;

  const renderLesson = useCallback(
    ({ item: lesson }: ListRenderItemInfo<PersonLesson>) => (
      <PersonLessonRow
        lesson={lesson}
        next={lesson.lessonId === nextId}
        onOpen={() => onOpenLesson(lesson.lessonId)}
        onRead={() => {
          // D25: the in-app browser, so coming back is one tap.
          const { passageRef, lang: lessonLang } = lesson.entry.lesson;
          WebBrowser.openBrowserAsync(readerUrl(passageRef, lessonLang)).catch(() =>
            log.warn('The reader could not be opened'),
          );
        }}
      />
    ),
    [nextId, onOpenLesson],
  );

  const back = <IconButton icon="arrow-back" label={t('courses.back')} onPress={onBack} />;
  if (!view) {
    return (
      <Screen>
        {back}
        <EmptyState line={t('people.notFound')} mood="thinking" />
      </Screen>
    );
  }
  const { person } = view;
  const related = person.related.flatMap((id) => people.find((p) => p.person.id === id) ?? []);
  const muted = { value: road.muted };
  return (
    <Screen fullBleed background={road.sky}>
      <FlatList
        testID="person-lessons-list"
        data={lessons}
        keyExtractor={keyOf}
        renderItem={renderLesson}
        ItemSeparatorComponent={Separator}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        contentContainerStyle={[styles.column, { paddingHorizontal: padding }]}
        ListHeaderComponent={
          <View style={[styles.section, lessons.length > 0 && styles.headerGap]}>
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
            <View accessible accessibilityLabel={personProgressLabel(view, t)}>
              <PersonProgress view={view} />
            </View>
            {lessons.length > 0 ? (
              <Text variant="label" accessibilityRole="header" color={muted} style={styles.caps}>
                {t('people.lessons')}
              </Text>
            ) : null}
          </View>
        }
        ListFooterComponent={
          related.length > 0 ? (
            <View style={[styles.section, styles.footerGap]}>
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
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: {
    width: '100%',
    maxWidth: sizes.contentMaxWidth,
    alignSelf: 'center',
    paddingVertical: spacing.l,
  },
  section: { gap: spacing.l },
  headerGap: { marginBottom: spacing.l },
  footerGap: { marginTop: spacing.l },
  separator: { height: spacing.l },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.l },
  headerText: { flexGrow: 1, flexBasis: sizes.courseTextMin, gap: spacing.xs },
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
