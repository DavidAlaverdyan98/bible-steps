import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Lang } from '@/domain/types.ts';
import { toLang } from '@/domain/languages.ts';
import { useSettings } from '@/state/settings';
import { Hero } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { LanguageOptions } from './LanguageOptions';

/**
 * S01: the hero waves; choosing a language switches the app at once and moves on to the start page
 * (R1, D106), which has the ways to sign in.
 */
export function LanguageStep({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation();
  // Before a choice, i18n follows the phone's language: that button is the highlighted one.
  const current: Lang = toLang(i18n.language);
  const choose = (language: Lang) => {
    useSettings.getState().setUiLanguage(language);
    onDone();
  };
  return (
    <Screen scroll>
      <View style={styles.center}>
        <Hero mood="wave" size="l" say={t('onboarding.hello')} />
        {/* The app's name is the same in every language. */}
        <Text variant="title" align="center">
          Bible Steps
        </Text>
        <Text color="textMuted" align="center">
          {t('onboarding.chooseLanguage')}
        </Text>
      </View>
      <LanguageOptions current={current} onChoose={choose} />
    </Screen>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', gap: spacing.l } });
