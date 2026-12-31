import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Provider } from '@/api/backend';
import { MIN_ACCOUNT_AGE } from '@/domain/config.ts';
import type { Result } from '@/lib/result';
import { Hero } from '@/ui/hero/Hero';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import type { FlowError, SignInOutcome } from './accountFlow';
import { AppleSignInButton } from './AppleSignInButton';
import type { LocalTestAccount, LocalTestAccountId } from './localTestAccounts';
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
  onProvider: (provider: Provider) => Promise<Result<SignInOutcome, FlowError>>;
  onAccept: () => Promise<Result<SignInOutcome, FlowError>>;
  onCancel: () => Promise<Result<true, FlowError>>;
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
    ((id: LocalTestAccountId) => Promise<Result<SignInOutcome, FlowError>>) | undefined;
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
  const allChecked = checks.data && checks.terms && checks.age;
  const needsChecks = mode !== 'sign_in';
  // D104: only before any account is signed in here (never on the consent step).
  const notNow = mode === 'sign_up' ? props.onNotNow : undefined;

  const finish = (
    result: Result<SignInOutcome, FlowError>,
    failed: 'account.failed' | 'account.consentFailed',
  ) => {
    if (result.ok) {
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
    const kind = result.error.kind;
    if (kind === 'cancelled') return;
    setError(
      t(
        kind === 'offline'
          ? 'account.offline'
          : kind === 'unavailable'
            ? 'account.unavailable'
            : failed,
      ),
    );
  };
  const run = async (
    action: () => Promise<Result<SignInOutcome, FlowError>>,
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
    ) : (
      <View style={styles.buttons}>
        {props.appleShown ? (
          <AppleSignInButton
            label={t('account.apple')}
            signUp={props.mode === 'sign_up'}
            onPress={() => void run(() => props.onProvider('apple'))}
            disabled={providerDisabled}
          />
        ) : null}
        {props.googleShown ? (
          <Button
            label={t('account.google')}
            icon="logo-google"
            variant={props.appleShown ? 'secondary' : 'primary'}
            onPress={() => void run(() => props.onProvider('google'))}
            disabled={providerDisabled}
            loading={busy}
            fullWidth
          />
        ) : null}
        {props.localAccounts && props.localAccounts.length > 0 && props.onLocalAccount ? (
          <View style={styles.localSection}>
            <Text variant="caption" color="textMuted">
              {t('dev.localAccountsTitle')}
            </Text>
            <View style={styles.localRow}>
              {props.localAccounts.map((acc) => {
                const onLocal = props.onLocalAccount;
                return (
                  <View key={acc.id} style={styles.localButton}>
                    <Button
                      label={t('dev.localAccountButton', { label: acc.label })}
                      variant="secondary"
                      onPress={() => {
                        if (onLocal) void run(() => onLocal(acc.id));
                      }}
                      disabled={providerDisabled}
                      fullWidth
                    />
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
        {notNow ? (
          <Button
            label={t('account.notNow')}
            variant="ghost"
            onPress={notNow}
            disabled={busy}
            fullWidth
          />
        ) : null}
      </View>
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
      {needsChecks ? (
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
  localSection: { gap: spacing.xs, paddingTop: spacing.xs },
  localRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  localButton: { flexGrow: 1, minWidth: 96 },
});
