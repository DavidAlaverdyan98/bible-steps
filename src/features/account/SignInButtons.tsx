import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { AppleSignInButton } from './AppleSignInButton';
import type { LocalTestAccount, LocalTestAccountId } from './localTestAccounts';

export type SignInButtonsProps = {
  /** S11 in sign-up mode: Apple's button says "Sign up". */
  signUp: boolean;
  appleShown: boolean;
  googleShown: boolean;
  /** D105: behind FACEBOOK_SIGN_IN_ENABLED. */
  facebookShown: boolean;
  /** D105: whenever accounts are on. */
  emailShown: boolean;
  /** The boxes aren't ticked yet, or something is running. */
  disabled: boolean;
  busy: boolean;
  onApple: () => void;
  onGoogle: () => void;
  onFacebook: () => void;
  onEmail: () => void;
  localAccounts?: readonly LocalTestAccount[] | undefined;
  onLocalAccount?: ((id: LocalTestAccountId) => void) | undefined;
  /** D104: "Not now", signed out in sign-up mode only. */
  onNotNow?: (() => void) | undefined;
  /** D106, the start page: the same button reads "Continue as a guest", drawn as a full button. */
  guest?: boolean;
};

/** S11's ways in (R25, D105): Apple, Google, Facebook, email, then "Not now" (or, D106, guest). */
export function SignInButtons(props: SignInButtonsProps) {
  const { t } = useTranslation();
  // The first button shown is the main one; the others are secondary.
  const primaryTaken = props.appleShown;
  const googleVariant = primaryTaken ? 'secondary' : 'primary';
  const local = props.localAccounts && props.localAccounts.length > 0 ? props.onLocalAccount : null;
  return (
    <View style={styles.buttons}>
      {props.appleShown ? (
        <AppleSignInButton
          label={t('account.apple')}
          signUp={props.signUp}
          onPress={props.onApple}
          disabled={props.disabled}
        />
      ) : null}
      {props.googleShown ? (
        <Button
          label={t('account.google')}
          icon="logo-google"
          variant={googleVariant}
          onPress={props.onGoogle}
          disabled={props.disabled}
          loading={props.busy}
          fullWidth
        />
      ) : null}
      {props.facebookShown ? (
        <Button
          label={t('account.facebook.button')}
          icon="logo-facebook"
          variant={primaryTaken || props.googleShown ? 'secondary' : 'primary'}
          onPress={props.onFacebook}
          disabled={props.disabled}
          fullWidth
        />
      ) : null}
      {props.emailShown ? (
        <Button
          label={t('account.email.button')}
          icon="mail-outline"
          variant={
            primaryTaken || props.googleShown || props.facebookShown ? 'secondary' : 'primary'
          }
          onPress={props.onEmail}
          disabled={props.disabled}
          fullWidth
        />
      ) : null}
      {local && props.localAccounts ? (
        <View style={styles.localSection}>
          <Text variant="caption" color="textMuted">
            {t('dev.localAccountsTitle')}
          </Text>
          <View style={styles.localRow}>
            {props.localAccounts.map((acc) => (
              <View key={acc.id} style={styles.localButton}>
                <Button
                  label={t('dev.localAccountButton', { label: acc.label })}
                  variant="secondary"
                  onPress={() => local(acc.id)}
                  disabled={props.disabled}
                  fullWidth
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {props.onNotNow ? (
        <Button
          label={t(props.guest ? 'start.guest' : 'account.notNow')}
          icon={props.guest ? 'person-outline' : undefined}
          variant={props.guest ? 'secondary' : 'ghost'}
          onPress={props.onNotNow}
          disabled={props.busy}
          fullWidth
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: spacing.m },
  localSection: { gap: spacing.xs, paddingTop: spacing.xs },
  localRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  localButton: { flexGrow: 1, minWidth: 96 },
});
