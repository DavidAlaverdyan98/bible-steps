import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { EmailAuthError } from '@/api/emailAuth';
import { PASSWORD_MIN_CHARS } from '@/domain/config.ts';
import type { Result } from '@/lib/result';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { spacing } from '@/ui/tokens';

import type { SignInOutcome } from './accountFlow';
import { EmailCodeStep } from './EmailCodeStep';
import type { EmailFlowError, EmailSignInError } from './emailFlow';
import { signInErrorKey } from './signInErrors';

/** What the email panel can ask for; the route binds them to emailFlow.ts. */
export type EmailActions = {
  signUp: (email: string, password: string) => Promise<Result<'code_sent', EmailFlowError>>;
  /** The password typed at sign-up (or sign-in) is saved right after the code (D105). */
  confirm: (
    email: string,
    code: string,
    password: string,
  ) => Promise<Result<SignInOutcome, EmailSignInError>>;
  signIn: (email: string, password: string) => Promise<Result<SignInOutcome, EmailSignInError>>;
  sendReset: (email: string) => Promise<Result<'code_sent', EmailFlowError>>;
  reset: (
    email: string,
    code: string,
    password: string,
  ) => Promise<Result<SignInOutcome, EmailSignInError>>;
  resend: (email: string, purpose: 'signup' | 'recovery') => Promise<Result<true, EmailAuthError>>;
};

type Step = 'sign_up' | 'sign_in' | 'forgot' | 'code' | 'reset';

export type EmailSignInProps = {
  start: 'sign_up' | 'sign_in';
  actions: EmailActions;
  now: () => number;
  /** Signed in; S11 goes on as after Apple or Google. */
  onSignedIn: (outcome: SignInOutcome) => void;
  /** Back to the other ways of signing in. */
  onBack: () => void;
};

/** D105: sign up, sign in and "Forgot password" with an email, each ending in a 6-digit code. */
export function EmailSignIn(props: EmailSignInProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>(props.start);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);

  const go = (next: Step) => {
    setError(null);
    setNotice(null);
    setStep(next);
  };
  const codeSent = (next: 'code' | 'reset') => {
    setSentAt(props.now());
    go(next);
  };
  const run = async <T,>(
    action: () => Promise<Result<T, EmailSignInError>>,
    then: (value: T) => void,
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await action();
      if (result.ok) {
        then(result.value);
        return;
      }
      // The right password on an unconfirmed address: a new code is on its way.
      if (result.error.kind === 'not_confirmed') {
        codeSent('code');
        setNotice(t('account.email.notConfirmed'));
        return;
      }
      const key = signInErrorKey(result.error);
      if (key) setError(t(key, { min: PASSWORD_MIN_CHARS }));
    } finally {
      setBusy(false);
    }
  };
  const { actions } = props;

  if (step === 'code' || step === 'reset') {
    const purpose = step === 'code' ? 'signup' : 'recovery';
    return (
      <EmailCodeStep
        email={email.trim()}
        purpose={purpose}
        sentAt={sentAt}
        now={props.now}
        busy={busy}
        error={error}
        notice={notice}
        onSubmit={(code, next) =>
          void run(
            () =>
              purpose === 'signup'
                ? actions.confirm(email, code, password)
                : actions.reset(email, code, next),
            props.onSignedIn,
          )
        }
        onResend={() =>
          void run(
            () => actions.resend(email, purpose),
            () => {
              setSentAt(props.now());
              setNotice(t('account.email.resent'));
            },
          )
        }
        onSignIn={() => go('sign_in')}
        onReset={() => go('forgot')}
        onBack={() => go(purpose === 'signup' ? 'sign_up' : 'forgot')}
      />
    );
  }

  const title = {
    sign_up: 'account.email.signUpTitle',
    sign_in: 'account.email.signInTitle',
    forgot: 'account.email.forgotTitle',
  } as const;
  const submit = () => {
    if (busy) return;
    if (step === 'sign_up')
      void run(
        () => actions.signUp(email, password),
        () => codeSent('code'),
      );
    else if (step === 'sign_in') void run(() => actions.signIn(email, password), props.onSignedIn);
    else
      void run(
        () => actions.sendReset(email),
        () => codeSent('reset'),
      );
  };
  const submitLabel = {
    sign_up: 'account.email.createAccount',
    sign_in: 'account.email.signIn',
    forgot: 'account.email.sendCode',
  } as const;

  return (
    <View style={styles.panel}>
      <Text variant="heading" accessibilityRole="header">
        {t(title[step])}
      </Text>
      {step === 'forgot' ? <Text color="textMuted">{t('account.email.forgotBody')}</Text> : null}
      <TextField
        kind="email"
        label={t('account.email.emailLabel')}
        value={email}
        onChangeText={setEmail}
        editable={!busy}
        onSubmitEditing={step === 'forgot' ? submit : undefined}
      />
      {step !== 'forgot' ? (
        <TextField
          kind={step === 'sign_up' ? 'newPassword' : 'password'}
          label={t('account.email.passwordLabel')}
          hint={
            step === 'sign_up'
              ? t('account.email.passwordHint', { min: PASSWORD_MIN_CHARS })
              : undefined
          }
          value={password}
          onChangeText={setPassword}
          editable={!busy}
          onSubmitEditing={submit}
        />
      ) : null}
      {error ? (
        <Text color="errorText" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button
        label={t(submitLabel[step])}
        onPress={submit}
        disabled={email.trim() === '' || (step !== 'forgot' && password === '')}
        loading={busy}
        fullWidth
      />
      {step === 'sign_in' ? (
        <Button label={t('account.email.forgot')} variant="ghost" onPress={() => go('forgot')} />
      ) : null}
      <Button
        label={t(step === 'sign_up' ? 'account.email.toSignIn' : 'account.email.toSignUp')}
        variant="ghost"
        onPress={() => go(step === 'sign_up' ? 'sign_in' : 'sign_up')}
        disabled={busy}
      />
      <Button
        label={t('account.email.back')}
        variant="ghost"
        onPress={step === 'forgot' ? () => go('sign_in') : props.onBack}
        disabled={busy}
        fullWidth
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.m },
});
