import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Lang } from '@/domain/types.ts';
import { toLang } from '@/domain/languages.ts';
import { Button } from '@/ui/Button';
import { useSettings } from '@/state/settings';
import { Hero } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { LanguageOptions } from './LanguageOptions';

/**
 * S01: the hero waves; choosing a language switches the app at once and moves on (R1). With accounts
 * on (Step 2), "I already have an account" opens S11 in sign-in mode.
 */
export function LanguageStep({
  onDone,
  onHaveAccount,
}: {
  onDone: () => void;
  onHaveAccount?: (() => void) | undefined;
}) {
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
      {onHaveAccount ? (
        <Button
          label={t('onboarding.haveAccount')}
          variant="ghost"
          onPress={onHaveAccount}
          fullWidth
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', gap: spacing.l } });
