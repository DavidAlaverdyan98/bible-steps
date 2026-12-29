import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PersonView } from '@/state/peopleModel';
import { useContentLanguage } from '@/state/selectors';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { ProgressBar } from '@/ui/ProgressBar';
import { SceneCard } from '@/ui/SceneCard';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

import { PersonIcon } from './PersonIcon';

export type PeopleScreenProps = {
  people: readonly PersonView[];
  onOpenPerson: (personId: string) => void;
  onBack: () => void;
};

/** D96: every person this build shows, with a logo, name and how many of their lessons are done. */
export function PeopleScreen({ people, onOpenPerson, onBack }: PeopleScreenProps) {
  const { t } = useTranslation();
  const { road, colors } = useTheme();
  const lang = useContentLanguage();
  return (
    <Screen scroll background={road.sky}>
      <IconButton icon="arrow-back" label={t('courses.back')} onPress={onBack} />
      <Text variant="title" accessibilityRole="header">
        {t('people.title')}
      </Text>
      {people.length === 0 ? <EmptyState line={t('people.notFound')} mood="thinking" /> : null}
      {people.map(({ person, lessons, done }) => {
        const name = person.name[lang];
        const subtitle = person.subtitle[lang];
        const total = lessons.length;
        return (
          <Pressable
            key={person.id}
            accessibilityRole="button"
            accessibilityLabel={`${name}. ${subtitle}. ${t('people.progressLabel', { count: done, total })}`}
            onPress={() => onOpenPerson(person.id)}
          >
            <SceneCard style={styles.card}>
              <PersonIcon icon={person.icon} size={sizes.personTile.list} />
              <View style={styles.text}>
                <Text variant="label">{name}</Text>
                <Text variant="caption" color={{ value: road.muted }}>
                  {subtitle}
                </Text>
                <View style={styles.progress}>
                  <View
                    style={styles.bar}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <ProgressBar
                      done={done}
                      total={total}
                      height={spacing.s}
                      colors={{ fill: colors.success, track: road.barTrack }}
                    />
                  </View>
                  <Text variant="caption" color={{ value: road.muted }}>
                    {t('people.progress', { count: done, total })}
                  </Text>
                </View>
              </View>
            </SceneCard>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.m, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.m },
  text: { flexGrow: 1, flexBasis: sizes.courseTextMin, gap: spacing.xs },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  bar: { flexGrow: 1, flexBasis: sizes.courseTextMin / 2 },
});
