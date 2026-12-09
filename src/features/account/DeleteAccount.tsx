import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View, type HostInstance } from 'react-native';

import type { ApiError } from '@/api/backend';
import type { Result } from '@/lib/result';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

export type DeleteAccountProps = {
  /** While signing out: the button waits. */
  disabled?: boolean;
  /** R28: deletes the account on the server, then clears this phone. */
  deleteAccount: () => Promise<Result<true, ApiError>>;
  /** After deleting: back to S01. */
  onDeleted: () => void;
};

const ITEMS = [
  'account.deleteItemAccount',
  'account.deleteItemLessons',
  'account.deleteItemStreak',
  'account.deleteItemCourses',
] as const;

/**
 * S13's Delete account (R28, docs/privacy.md): what is deleted, then a second, final question.
 * If the server can't be reached or refuses, nothing is deleted and the screen says so.
 */
export function DeleteAccount({ deleteAccount, onDeleted, disabled = false }: DeleteAccountProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<'list' | 'sure' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HostInstance>(null);
  const close = () => setStep(null);

  const confirm = async () => {
    setBusy(true);
    const result = await deleteAccount();
    setBusy(false);
    close();
    if (result.ok) {
      onDeleted();
      return;
    }
    const message = t(
      result.error.kind === 'offline'
        ? 'account.deleteOffline'
        : result.error.kind === 'unauthorized'
          ? 'account.deleteSignInAgain'
          : 'account.deleteFailed',
    );
    setError(message);
    // The sheet closed; say it aloud, as a new alert text isn't always read out.
    AccessibilityInfo.announceForAccessibility(message);
  };

  return (
    <>
      <Button
        label={t('account.delete')}
        variant="danger"
        disabled={disabled}
        onPress={() => {
          setError(null);
          setStep('list');
        }}
        fullWidth
      />
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" color="errorText">
          {error}
        </Text>
      ) : null}
      <Sheet visible={step === 'list'} onRequestClose={close} focusRef={cancelRef}>
        <Text variant="heading">{t('account.deleteTitle')}</Text>
        <Text>{t('account.deleteIntro')}</Text>
        <View style={styles.list} accessibilityRole="list">
          {ITEMS.map((key) => (
            <View key={key} style={styles.item}>
              <Text accessibilityElementsHidden importantForAccessibility="no">
                •
              </Text>
              <Text style={styles.itemText}>{t(key)}</Text>
            </View>
          ))}
        </View>
        <Text variant="label">{t('account.deleteCannotUndo')}</Text>
        <Button
          label={t('common.continue')}
          variant="danger"
          onPress={() => setStep('sure')}
          fullWidth
        />
        <Button
          ref={cancelRef}
          label={t('common.cancel')}
          variant="secondary"
          onPress={close}
          fullWidth
        />
      </Sheet>
      <Sheet
        visible={step === 'sure'}
        onRequestClose={busy ? undefined : close}
        focusRef={cancelRef}
      >
        <Text variant="heading">{t('account.deleteSureTitle')}</Text>
        <Text>{t('account.deleteSureBody')}</Text>
        <Button
          label={t('account.deleteFinal')}
          variant="danger"
          onPress={() => void confirm()}
          loading={busy}
          fullWidth
        />
        <Button
          ref={cancelRef}
          label={t('common.cancel')}
          variant="secondary"
          onPress={close}
          disabled={busy}
          fullWidth
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  item: { flexDirection: 'row', gap: spacing.s },
  itemText: { flex: 1 },
});
