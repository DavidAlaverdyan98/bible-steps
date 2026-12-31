import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { EMAIL_CODE_MINUTES, PASSWORD_MIN_CHARS } from '@/domain/config.ts';
import { cleanCode, codeComplete, resendWaitSeconds } from '@/domain/emailAuth.ts';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { spacing } from '@/ui/tokens';

export type EmailCodeStepProps = {
  email: string;
  /** signup: confirm the address. recovery: the code and a new password. */
  purpose: 'signup' | 'recovery';
  /** When the last code was asked for (ms). */
  sentAt: number;
  now: () => number;
  busy: boolean;
  error: string | null;
  /** A line after a new code was sent. */
  notice: string | null;
  onSubmit: (code: string, newPassword: string) => void;
  onResend: () => void;
  onSignIn: () => void;
  onReset: () => void;
  onBack: () => void;
};

/** D105: the 6-digit code (numbers keyboard, paste works), resend after 60 s, and what to try. */
export function EmailCodeStep(props: EmailCodeStepProps) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  // The clock, read once a second, so the wait counts down. Just after a resend it may be a little
  // older than sentAt; the wait is then 60 s until the next tick.
  const { now } = props;
  const [nowMs, setNowMs] = useState(() => now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(now()), 1000);
    return () => clearInterval(timer);
  }, [now]);
  const wait = resendWaitSeconds(props.sentAt, nowMs);
  const recovery = props.purpose === 'recovery';
  const ready = codeComplete(code) && (!recovery || password.length > 0);
  const submit = () => {
    if (ready && !props.busy) props.onSubmit(code, password);
  };

  return (
    <View style={styles.step}>
      <Text variant="heading" accessibilityRole="header">
        {t(recovery ? 'account.email.forgotTitle' : 'account.email.codeTitle')}
      </Text>
      <Text color="textMuted">
        {t(recovery ? 'account.email.resetBody' : 'account.email.codeBody', {
          email: props.email,
          minutes: EMAIL_CODE_MINUTES,
        })}
      </Text>
      <TextField
        kind="code"
        label={t('account.email.codeLabel')}
        value={code}
        onChangeText={(text) => setCode(cleanCode(text))}
        editable={!props.busy}
        onSubmitEditing={submit}
      />
      {recovery ? (
        <TextField
          kind="newPassword"
          label={t('account.email.newPasswordLabel')}
          hint={t('account.email.passwordHint', { min: PASSWORD_MIN_CHARS })}
          value={password}
          onChangeText={setPassword}
          editable={!props.busy}
          onSubmitEditing={submit}
        />
      ) : null}
      {props.error ? (
        <Text color="errorText" accessibilityRole="alert">
          {props.error}
        </Text>
      ) : null}
      {props.notice ? (
        <Text color="textMuted" accessibilityLiveRegion="polite">
          {props.notice}
        </Text>
      ) : null}
      <Button
        label={t(recovery ? 'account.email.savePassword' : 'account.email.confirm')}
        onPress={submit}
        disabled={!ready}
        loading={props.busy}
        fullWidth
      />
      <Button
        label={
          wait > 0 ? t('account.email.resendIn', { seconds: wait }) : t('account.email.resend')
        }
        variant="secondary"
        onPress={props.onResend}
        disabled={wait > 0 || props.busy}
        fullWidth
      />
      {recovery ? null : (
        <>
          <Text color="textMuted">{t('account.email.noCode')}</Text>
          <View style={styles.links}>
            <Button
              label={t('account.email.signIn')}
              variant="ghost"
              onPress={props.onSignIn}
              disabled={props.busy}
            />
            <Button
              label={t('account.email.resetPassword')}
              variant="ghost"
              onPress={props.onReset}
              disabled={props.busy}
            />
          </View>
        </>
      )}
      <Button
        label={t('account.email.back')}
        variant="ghost"
        onPress={props.onBack}
        disabled={props.busy}
        fullWidth
      />
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: spacing.m },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
});
