import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Hero } from '@/ui/hero/Hero';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import type { SignUpMode } from './SignUpScreen';

const TITLE = {
  start: 'start.title',
  sign_up: 'account.title',
  sign_in: 'account.signInTitle',
  consent: 'account.consentTitle',
} as const;
const BODY = {
  start: 'start.body',
  sign_up: 'account.body',
  sign_in: 'account.signInBody',
  consent: 'account.consentBody',
} as const;

/**
 * S11's top: the waving lamp, the title and one line. The start page (D106) has the large lamp
 * above a centred welcome; the other modes a small lamp beside the title.
 */
export function SignUpHeader({ mode }: { mode: SignUpMode }) {
  const { t } = useTranslation();
  if (mode === 'start') {
    return (
      <View style={styles.start}>
        <Hero mood="wave" size="l" />
        <Text variant="title" align="center" accessibilityRole="header">
          {t(TITLE.start)}
        </Text>
        <Text color="textMuted" align="center">
          {t(BODY.start)}
        </Text>
      </View>
    );
  }
  return (
    <>
      <View style={styles.row}>
        <Hero mood="wave" size="s" />
        <View style={styles.text}>
          <Text variant="title">{t(TITLE[mode])}</Text>
        </View>
      </View>
      <Text color="textMuted">{t(BODY[mode])}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  start: { alignItems: 'center', gap: spacing.m },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.l },
  text: { flex: 1 },
});
