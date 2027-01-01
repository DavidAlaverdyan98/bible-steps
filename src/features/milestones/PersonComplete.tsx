import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ContentLanguage } from '@/content/schema';
import type { MomentResult } from '@/lib/moments';
import { PersonIcon } from '@/features/people/PersonIcon';
import { nextPeople, usePeople } from '@/state/people';
import { HeroSheet } from '@/ui/HeroSheet';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

export type PersonCompleteProps = {
  /** The person's `order`, which is their level in People of the Bible. */
  level: number;
  lang: ContentLanguage;
  moment: MomentResult;
  onOpenPerson: (personId: string) => void;
  onContinue: () => void;
};

/**
 * D98: a person's story finished. Their name as the title, "You finished this story." (no case
 * ending to get wrong in Armenian), their logo, the lessons done and up to three people to read
 * next; no level text and nothing opened, since people don't lock each other. Nothing is earned
 * beyond the lesson itself.
 */
export function PersonComplete({
  level,
  lang,
  moment,
  onOpenPerson,
  onContinue,
}: PersonCompleteProps) {
  const { t } = useTranslation();
  const { road } = useTheme();
  const people = usePeople();
  const me = people.find((p) => p.person.order === level);
  const next = me ? nextPeople(me.person.id, people) : [];
  const name = me?.person.name[lang] ?? '';
  return (
    <HeroSheet
      screen
      visible
      variant="celebration"
      title={name}
      line={moment.line ? t(moment.line.key, moment.line.values ?? {}) : undefined}
      onRequestClose={onContinue}
      primary={{ label: t('common.continue'), onPress: onContinue }}
    >
      {me ? (
        <View style={styles.center}>
          <Text align="center">{t('people.completeStory')}</Text>
          <PersonIcon icon={me.person.icon} size={sizes.personTile.header} />
          <Text color="textMuted" align="center">
            {t('people.completeCount', { count: me.person.lessons.length })}
          </Text>
        </View>
      ) : null}
      {next.length > 0 ? (
        <View style={styles.next}>
          <Text variant="heading" accessibilityRole="header">
            {t('people.completeNext')}
          </Text>
          {next.map(({ person }) => (
            <Pressable
              key={person.id}
              accessibilityRole="button"
              accessibilityLabel={t('people.completeNextLabel', { name: person.name[lang] })}
              onPress={() => onOpenPerson(person.id)}
              style={[styles.chip, { backgroundColor: road.panel, borderColor: road.border }]}
            >
              <PersonIcon icon={person.icon} size={sizes.personTile.related} />
              <View style={styles.chipText}>
                <Text variant="label">{person.name[lang]}</Text>
                <Text variant="caption" color={{ value: road.muted }}>
                  {person.subtitle[lang]}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
    </HeroSheet>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.m },
  next: { gap: spacing.s },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    minHeight: sizes.touchTarget,
    padding: spacing.s,
    borderRadius: radius.m,
    borderWidth: borderWidth.thin,
  },
  chipText: { flex: 1, gap: spacing.xs },
});
