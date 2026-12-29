import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Pressable3D } from '@/ui/Pressable3D';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { radius, sizes, spacing } from '@/ui/tokens';

import { PersonIcon } from './PersonIcon';

/** D98: the folder on the Courses tab that opens People of the Bible. */
export function PeopleFolderCard({
  count,
  icons,
  onOpen,
}: {
  count: number;
  /** A few logos to show on the folder, decorative. */
  icons: readonly string[];
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { colors, road } = useTheme();
  const muted = { value: road.muted };
  return (
    <SceneCard style={styles.card}>
      <View style={styles.intro}>
        <View
          style={styles.icons}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {icons.slice(0, 3).map((icon) => (
            <PersonIcon key={icon} icon={icon} size={sizes.personTile.related} />
          ))}
        </View>
        <View style={styles.text}>
          <Text variant="button" accessibilityRole="header">
            {t('people.title')}
          </Text>
          <Text variant="caption" color={muted}>
            {t('people.folderSubtitle')}
          </Text>
          <Text variant="caption" color={muted}>
            {t('people.count', { count })}
          </Text>
        </View>
      </View>
      <Pressable3D
        accessibilityRole="button"
        accessibilityLabel={t('people.openLabel')}
        onPress={onOpen}
        faceColor={road.panel}
        edgeColor={colors.primaryEdge}
        borderColor={colors.primaryEdge}
        radius={radius.m}
        faceStyle={styles.action}
      >
        <Text variant="label" align="center" color="primaryText">
          {t('people.open')}
        </Text>
      </Pressable3D>
    </SceneCard>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.m, gap: spacing.s },
  intro: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.m },
  icons: { flexDirection: 'row', gap: spacing.xs },
  text: { flexGrow: 1, flexBasis: sizes.courseTextMin, gap: spacing.xs },
  action: {
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.s,
    justifyContent: 'center',
  },
});
