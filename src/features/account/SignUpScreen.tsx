import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Provider } from '@/api/backend';
import { MIN_ACCOUNT_AGE, PASSWORD_MIN_CHARS } from '@/domain/config.ts';
import { ok, type Result } from '@/lib/result';
import { Hero } from '@/ui/hero/Hero';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import type { SignInOutcome } from './accountFlow';
import type { EmailSignInError } from './emailFlow';
import { EmailSignIn, type EmailActions } from './EmailSignIn';
import type { LocalTestAccount, LocalTestAccountId } from './localTestAccounts';
import { SignInButtons } from './SignInButtons';
import { signInErrorKey } from './signInErrors';
import { LocalSaveWarning } from '../lesson/LocalSaveWarning';
import { LoseUnsavedSheet } from './LoseUnsavedSheet';
import { OtherAccountsLessons } from './OtherAccountsLessons';

/** sign_up: after the first lesson, or from Friends, invites and Support. sign_in: from S01.
    consent: signed in, boxes still needed. */
export type SignUpMode = 'sign_up' | 'sign_in' | 'consent';

export type SignUpScreenProps = {
  mode: SignUpMode;
  /** Apple sign-in exists only on iPhone. */
  appleShown: boolean;
  /** Google sign-in needs its native module, which Expo Go doesn't have (D95). */
  googleShown: boolean;
  privacyUrl: string | undefined;
  termsUrl: string | undefined;
  onProvider: (provider: Provider) => Promise<Result<SignInOutcome, EmailSignInError>>;
  /** D105: shown when FACEBOOK_SIGN_IN_ENABLED is on. */
  facebookShown?: boolean;
  onFacebook?: (() => Promise<Result<SignInOutcome, EmailSignInError>>) | undefined;
  /** D105: email sign-in; absent when accounts are off. */
  email?: EmailActions | undefined;
  /** The clock for the 60-second resend wait. */
  now?: () => number;
  onAccept: () => Promise<Result<SignInOutcome, EmailSignInError>>;
  onCancel: () => Promise<Result<true, EmailSignInError>>;
  onOpenLink: (url: string) => void;
  onDone: () => void;
  /** D63: unsaved lessons from other accounts on this phone, read once signed in. */
  otherAccountsLessons: () => number;
  onDeleteOtherAccountsLessons: () => void;
  /** D59: unsent lessons Cancel on the checkboxes would lose; above 0 it asks first. */
  unsavedBeforeCancel: () => number;
  /** D81: dev-only local test accounts (empty/omitted outside local development builds). */
  localAccounts?: readonly LocalTestAccount[] | undefined;
  onLocalAccount?:
    ((id: LocalTestAccountId) => Promise<Result<SignInOutcome, EmailSignInError>>) | undefined;
  /**
   * D104: signed out, sign-up mode: "Not now" goes back without an account, and the screen says
   * that progress without an account is only on this phone.
   */
  onNotNow?: (() => void) | undefined;
};

type Checks = { data: boolean; terms: boolean; age: boolean };

/** S11: why sign up, the three required boxes (R27, D22), then Apple or Google (R25). */
export function SignUpScreen(props: SignUpScreenProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState(props.mode);
  const [checks, setChecks] = useState<Checks>({ data: false, terms: false, age: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [others, setOthers] = useState(0);
  const [retryCancel, setRetryCancel] = useState(false);
  const [losing, setLosing] = useState(0);
  const [emailOpen, setEmailOpen] = useState(false);
  const allChecked = checks.data && checks.terms && checks.age;
  const needsChecks = mode !== 'sign_in';
  // D104: only before any account is signed in here (never on the consent step).
  const notNow = mode === 'sign_up' ? props.onNotNow : undefined;

  const finish = (
    result: Result<SignInOutcome, EmailSignInError>,
    failed: 'account.failed' | 'account.consentFailed',
  ) => {
    if (result.ok) {
      setEmailOpen(false);
      if (result.value === 'consent') {
        setMode('consent');
        return;
      }
      // D63: lessons kept from another account are never sent here; ask before going on.
      const count = props.otherAccountsLessons();
      if (count > 0) setOthers(count);
      else props.onDone();
      return;
    }
    const key = signInErrorKey(result.error, failed);
    if (key) setError(t(key, { min: PASSWORD_MIN_CHARS }));
  };
  const run = async (
    action: () => Promise<Result<SignInOutcome, EmailSignInError>>,
    failed: 'account.failed' | 'account.consentFailed' = 'account.failed',
  ) => {
    setBusy(true);
    setError(null);
    try {
      finish(await action(), failed);
    } finally {
      setBusy(false);
    }
  };
  const cancelNow = async () => {
    setLosing(0);
    setBusy(true);
    try {
      const cancelled = await props.onCancel();
      if (!cancelled.ok) {
        setRetryCancel(true);
        setError(t('account.cancelFailed'));
      }
    } finally {
      setBusy(false);
    }
  };
  // D105: unlike Apple and Google, a Facebook cancel says what happened (the browser closed).
  const facebook = async (): Promise<Result<SignInOutcome, EmailSignInError>> => {
    if (!props.onFacebook) return ok('done');
    const result = await props.onFacebook();
    if (!result.ok && result.error.kind === 'cancelled') {
      setError(t('account.facebook.cancelled'));
    }
    return result;
  };
  // D59: Cancel signs out; if that loses unsent lessons, ask first.
  const cancel = async () => {
    const count = props.unsavedBeforeCancel();
    if (count > 0) setLosing(count);
    else await cancelNow();
  };

  const title = {
    sign_up: 'account.title',
    sign_in: 'account.signInTitle',
    consent: 'account.consentTitle',
  } as const;
  const body = {
    sign_up: 'account.body',
    sign_in: 'account.signInBody',
    consent: 'account.consentBody',
  } as const;
  const providerDisabled = busy || (needsChecks && !allChecked);
  const set = (key: keyof Checks) => (value: boolean) => setChecks((c) => ({ ...c, [key]: value }));
  const link = (label: string, url: string | undefined) =>
    url ? { label, onPress: () => props.onOpenLink(url) } : undefined;

  const footer =
    mode === 'consent' ? (
      <View style={styles.buttons}>
        <Button
          label={t('common.continue')}
          onPress={() => void run(props.onAccept, 'account.consentFailed')}
          disabled={!allChecked || retryCancel}
          loading={busy}
          fullWidth
        />
        <Button
          label={t(retryCancel ? 'account.retryCancel' : 'common.cancel')}
          variant="secondary"
          onPress={() => void cancel()}
          disabled={busy}
          fullWidth
        />
      </View>
    ) : emailOpen ? null : (
      <SignInButtons
        signUp={props.mode === 'sign_up'}
        appleShown={props.appleShown}
        googleShown={props.googleShown}
        facebookShown={props.facebookShown === true && props.onFacebook !== undefined}
        emailShown={props.email !== undefined}
        disabled={providerDisabled}
        busy={busy}
        onApple={() => void run(() => props.onProvider('apple'))}
        onGoogle={() => void run(() => props.onProvider('google'))}
        onFacebook={() => void run(facebook)}
        onEmail={() => {
          setError(null);
          setEmailOpen(true);
        }}
        localAccounts={props.localAccounts}
        onLocalAccount={
          props.onLocalAccount
            ? (id) => {
                const onLocal = props.onLocalAccount;
                if (onLocal) void run(() => onLocal(id));
              }
            : undefined
        }
        onNotNow={notNow}
      />
    );

  return (
    <Screen scroll footer={footer}>
      <LocalSaveWarning />
      <View style={styles.header}>
        <Hero mood="wave" size="s" />
        <View style={styles.headerText}>
          <Text variant="title">{t(title[mode])}</Text>
        </View>
      </View>
      <Text color="textMuted">{t(body[mode])}</Text>
      {notNow ? <Text color="textMuted">{t('account.localOnly')}</Text> : null}
      {needsChecks && !emailOpen ? (
        <View style={styles.checks}>
          <Checkbox
            label={t('account.agreeData')}
            checked={checks.data}
            onChange={set('data')}
            link={link(t('account.privacy'), props.privacyUrl)}
          />
          <Checkbox
            label={t('account.agreeTerms')}
            checked={checks.terms}
            onChange={set('terms')}
            link={link(t('account.terms'), props.termsUrl)}
          />
          <Checkbox
            label={t('account.age', { age: MIN_ACCOUNT_AGE })}
            checked={checks.age}
            onChange={set('age')}
          />
          <Text variant="caption" color="textMuted">
            {t('account.faithNote')}
          </Text>
          {!allChecked ? (
            <Text variant="caption" color="textMuted">
              {t('account.checkAll')}
            </Text>
          ) : null}
        </View>
      ) : null}
      {error ? (
        <Text color="errorText" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {emailOpen && props.email && mode !== 'consent' ? (
        <EmailSignIn
          start={props.mode === 'sign_in' ? 'sign_in' : 'sign_up'}
          actions={props.email}
          now={props.now ?? Date.now}
          onSignedIn={(outcome) => finish(ok(outcome), 'account.failed')}
          onBack={() => setEmailOpen(false)}
        />
      ) : null}
      <LoseUnsavedSheet
        count={losing}
        onLose={() => void cancelNow()}
        onBack={() => setLosing(0)}
      />
      <OtherAccountsLessons
        count={others}
        onDelete={() => {
          props.onDeleteOtherAccountsLessons();
          setOthers(0);
          props.onDone();
        }}
        onKeep={() => {
          setOthers(0);
          props.onDone();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.l },
  headerText: { flex: 1 },
  checks: { gap: spacing.s },
  buttons: { gap: spacing.m },
});
