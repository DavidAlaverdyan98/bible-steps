import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PASSWORD_MIN_CHARS } from '@/domain/config.ts';
import type { Result } from '@/lib/result';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { spacing } from '@/ui/tokens';

import type { EmailFlowError } from './emailFlow';
import { signInErrorKey } from './signInErrors';

export type ChangePasswordScreenProps = {
  change: (current: string, next: string) => Promise<Result<true, EmailFlowError>>;
  onDone: () => void;
};

/**
 * D105: Settings → Account → Change password. The current password is checked by signing in with
 * it again, so it works however long ago the person last signed in.
 */
export function ChangePasswordScreen({ change, onDone }: ChangePasswordScreenProps) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const save = async () => {
    if (busy || current === '' || next === '') return;
    setBusy(true);
    setError(null);
    try {
      const result = await change(current, next);
      if (result.ok) {
        setDone(true);
        return;
      }
      const key =
        result.error.kind === 'bad_credentials'
          ? 'account.email.changeBadCurrent'
          : signInErrorKey(result.error);
      if (key) setError(t(key, { min: PASSWORD_MIN_CHARS }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll>
      <Text variant="title">{t('account.email.changeTitle')}</Text>
      {done ? (
        <View style={styles.form}>
          <Text accessibilityLiveRegion="polite">{t('account.email.changed')}</Text>
          <Button label={t('common.close')} onPress={onDone} fullWidth />
        </View>
      ) : (
        <View style={styles.form}>
          <TextField
            kind="password"
            label={t('account.email.currentPasswordLabel')}
            value={current}
            onChangeText={setCurrent}
            editable={!busy}
          />
          <TextField
            kind="newPassword"
            label={t('account.email.newPasswordLabel')}
            hint={t('account.email.passwordHint', { min: PASSWORD_MIN_CHARS })}
            value={next}
            onChangeText={setNext}
            editable={!busy}
            onSubmitEditing={() => void save()}
          />
          {error ? (
            <Text color="errorText" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label={t('account.email.changeSave')}
            onPress={() => void save()}
            disabled={current === '' || next === ''}
            loading={busy}
            fullWidth
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.m },
});
