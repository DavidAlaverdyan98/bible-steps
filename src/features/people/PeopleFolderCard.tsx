import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Pressable3D } from '@/ui/Pressable3D';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { colors as palette, personIconColors, radius, sizes, spacing } from '@/ui/tokens';

import { PersonIcon } from './PersonIcon';

/** Four logos, two by two, filling a course tile: padding and gap are both `spacing.xs`. */
const MINI = (sizes.courseTile - 3 * spacing.xs) / 2;

/**
 * D98: the Bible Heroes folder on the Courses tab. Laid out like a CourseCard (stripe, tile, title
 * and text at the same left edge, a caption line, the button at its natural width) so it lines
 * up with them at every width and text size; the tile holds four heroes' logos. A tap anywhere on
 * the card opens it; screen readers get the heading and the button, as on a course card.
 */
export function PeopleFolderCard({
  count,
  icons,
  onOpen,
}: {
  count: number;
  /** Up to four logos for the folder tile, in grid order (see folderPeople.ts). Decorative. */
  icons: readonly string[];
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { colors, road, scheme } = useTheme();
  const tones = personIconColors[scheme];
  const muted = { value: road.muted };
  return (
    <Pressable accessible={false} onPress={onOpen} testID="people-folder-card">
      <SceneCard style={styles.card}>
        <View style={[styles.stripe, { backgroundColor: tones.accent }]} />
        <View style={styles.intro}>
          <View
            style={styles.tile}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: scheme === 'dark' ? palette.light.surface : tones.accent,
                  opacity: scheme === 'dark' ? 0.06 : 0.09,
                },
              ]}
            />
            {icons.slice(0, 4).map((icon) => (
              <PersonIcon key={icon} icon={icon} size={MINI} corner={radius.s} />
            ))}
          </View>
          <View style={styles.text}>
            <Text variant="button" accessibilityRole="header">
              {t('people.title')}
            </Text>
            <Text variant="caption" color={muted}>
              {t('people.folderSubtitle')}
            </Text>
          </View>
        </View>
        <Text variant="caption" color={muted}>
          {t('people.count', { count })}
        </Text>
        <View style={styles.row}>
          <Pressable3D
            accessibilityRole="button"
            accessibilityLabel={t('people.openLabel')}
            onPress={onOpen}
            faceColor={road.panel}
            edgeColor={colors.primaryEdge}
            borderColor={colors.primaryEdge}
            radius={radius.m}
            faceStyle={styles.action}
            style={styles.wrap}
          >
            <Text variant="label" align="center" color="primaryText">
              {t('people.open')}
            </Text>
          </Pressable3D>
        </View>
      </SceneCard>
    </Pressable>
  );
}

// The same measures as CourseCard's, so the cards line up.
const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    padding: spacing.m,
    paddingBottom: spacing.xs,
    paddingTop: spacing.xl,
    gap: spacing.s,
  },
  stripe: { position: 'absolute', top: 0, left: 0, right: 0, height: spacing.s },
  intro: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.m },
  tile: {
    width: sizes.courseTile,
    height: sizes.courseTile,
    borderRadius: radius.m,
    overflow: 'hidden',
    padding: spacing.xs,
    gap: spacing.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    justifyContent: 'center',
  },
  text: { flexGrow: 1, flexBasis: sizes.courseTextMin, gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' },
  wrap: { maxWidth: '100%' },
  action: {
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.s,
    justifyContent: 'center',
  },
});
