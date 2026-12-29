import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PersonView } from '@/state/people';
import { useContentLanguage } from '@/state/selectors';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { SceneCard } from '@/ui/SceneCard';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

import { PersonIcon } from './PersonIcon';
import { PersonProgress, personProgressLabel } from './PersonProgress';

export type PeopleScreenProps = {
  people: readonly PersonView[];
  onOpenPerson: (personId: string) => void;
  onBack: () => void;
};

/** D98: every person this build shows, with a logo, name and how many of their lessons are done. */
export function PeopleScreen({ people, onOpenPerson, onBack }: PeopleScreenProps) {
  const { t } = useTranslation();
  const { road } = useTheme();
  const lang = useContentLanguage();
  return (
    <Screen scroll background={road.sky}>
      <IconButton icon="arrow-back" label={t('courses.back')} onPress={onBack} />
      <Text variant="title" accessibilityRole="header">
        {t('people.title')}
      </Text>
      {people.length === 0 ? <EmptyState line={t('people.notFound')} mood="thinking" /> : null}
      {people.map((view) => {
        const { person } = view;
        const name = person.name[lang];
        const subtitle = person.subtitle[lang];
        return (
          <Pressable
            key={person.id}
            accessibilityRole="button"
            accessibilityLabel={`${name}. ${subtitle}. ${personProgressLabel(view, t)}`}
            onPress={() => onOpenPerson(person.id)}
          >
            <SceneCard style={styles.card}>
              <PersonIcon icon={person.icon} size={sizes.personTile.list} />
              <View style={styles.text}>
                <Text variant="label">{name}</Text>
                <Text variant="caption" color={{ value: road.muted }}>
                  {subtitle}
                </Text>
                <PersonProgress view={view} />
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
});
