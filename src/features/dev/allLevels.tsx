import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { create } from 'zustand';

import { env } from '@/config/env';
import type { ContentChannel } from '@/config/parseEnv';
import { Card } from '@/ui/Card';
import { ListItem } from '@/ui/ListItem';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

/* D95: "Show all levels", a development-build switch for checking lessons without playing through
   the levels before them. Metro swaps this file for allLevels.empty.tsx on preview and production
   channels (scripts/metro-dev-content.js), and check:release-bundle fails if the marker below
   appears in any release bundle. */

/** The switch's test ID; also check:release-bundle's marker for this file. */
export const ALL_LEVELS_MARKER = 'dev-show-all-levels';

/** Only a development build (__DEV__) on the development channel offers the switch. */
export function allLevelsAllowed(isDev: boolean, channel: ContentChannel): boolean {
  return isDev && channel === 'development';
}

/** Off at every start: never saved. */
export const useAllLevelsSwitch = create<{ on: boolean; set: (on: boolean) => void }>()((set) => ({
  on: false,
  set: (on) => set({ on }),
}));

/** True while the switch is on in a build that offers it. */
export function useShowAllLevels(): boolean {
  const on = useAllLevelsSwitch((s) => s.on);
  return on && allLevelsAllowed(__DEV__, env.contentChannel);
}

/** The switch, for Me → Settings' development tools; nothing where it isn't offered. */
export function AllLevelsSwitch() {
  const { t } = useTranslation();
  const on = useAllLevelsSwitch((s) => s.on);
  if (!allLevelsAllowed(__DEV__, env.contentChannel)) return null;
  return (
    <Card>
      <View style={styles.stack} testID={ALL_LEVELS_MARKER}>
        <ListItem
          title={t('dev.showAllLevels')}
          toggle={{ value: on, onChange: (value) => useAllLevelsSwitch.getState().set(value) }}
        />
        <Text variant="caption" color="textMuted">
          {t('dev.showAllLevelsHint')}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.s },
});
