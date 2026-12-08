import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

export type HomePlaceholderProps = {
  /** Development only: opens the component gallery. */
  onOpenGallery?: () => void;
  /** Development only: the saved-progress test panel. */
  devPanel?: ReactNode;
};

/** Temporary Home until Task 1.7. "Bible Steps" is the app's name in every language. */
export function HomePlaceholder({ onOpenGallery, devPanel }: HomePlaceholderProps) {
  const { t } = useTranslation();
  return (
    <Screen scroll={devPanel != null}>
      <View style={devPanel != null ? styles.top : styles.center}>
        <Hero mood="wave" size="l" />
        <Text variant="title" align="center">
          Bible Steps
        </Text>
        {onOpenGallery ? (
          <Button label={t('home.devGallery')} variant="secondary" onPress={onOpenGallery} />
        ) : null}
        {devPanel ? <View style={styles.panel}>{devPanel}</View> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  top: { alignItems: 'center', gap: spacing.xl },
  panel: { alignSelf: 'stretch' },
});
