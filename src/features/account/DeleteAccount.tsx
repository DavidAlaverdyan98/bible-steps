import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import type { ApiError } from '@/api/backend';
import type { Result } from '@/lib/result';
import { Button } from '@/ui/Button';
import { HeroSheet, SheetBox } from '@/ui/HeroSheet';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

export type DeleteAccountProps = {
  /** While signing out: the button waits. */
  disabled?: boolean;
  /** R28: deletes the account on the server, then clears this phone. */
  deleteAccount: () => Promise<Result<true, ApiError>>;
  /** After deleting: back to S01. */
  onDeleted: () => void;
  /**
   * D92: a monthly plan that will renew. Deleting doesn't stop it: the sheet says so and links to
   * where it is cancelled. Deleting still works.
   */
  renewingSupport?: { storeName: string; onCancel: () => void } | null;
  /** D108: a Bible Heroes plan that will renew: the same warning, its own store link. */
  renewingHeroes?: { storeName: string; onManage: () => void } | null;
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
export function DeleteAccount({
  deleteAccount,
  onDeleted,
  disabled = false,
  renewingSupport = null,
  renewingHeroes = null,
}: DeleteAccountProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<'list' | 'sure' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
        variant="secondary"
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
      <HeroSheet
        visible={step === 'list'}
        variant="danger"
        onRequestClose={close}
        title={t('account.deleteTitle')}
        line={t('account.deleteIntro')}
        primary={{ label: t('common.cancel'), onPress: close }}
        secondary={{ label: t('common.continue'), onPress: () => setStep('sure') }}
      >
        <SheetBox>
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
        </SheetBox>
        {renewingSupport ? (
          <View style={styles.list}>
            <Text color="warmText">
              {t('support.deleteWarning', { store: renewingSupport.storeName })}
            </Text>
            <Button
              label={t('support.deleteWarningLink', { store: renewingSupport.storeName })}
              variant="ghost"
              onPress={renewingSupport.onCancel}
            />
          </View>
        ) : null}
        {renewingHeroes ? (
          <View style={styles.list}>
            <Text color="warmText">
              {t('heroes.deleteWarning', { store: renewingHeroes.storeName })}
            </Text>
            <Button
              label={t('heroes.manage', { store: renewingHeroes.storeName })}
              variant="ghost"
              onPress={renewingHeroes.onManage}
            />
          </View>
        ) : null}
        <Text variant="label">{t('account.deleteCannotUndo')}</Text>
      </HeroSheet>
      <HeroSheet
        visible={step === 'sure'}
        variant="danger"
        onRequestClose={busy ? undefined : close}
        title={t('account.deleteSureTitle')}
        line={t('account.deleteSureBody')}
        primary={{ label: t('common.cancel'), onPress: close, disabled: busy }}
        secondary={{
          label: t('account.deleteFinal'),
          destructive: true,
          onPress: () => void confirm(),
          loading: busy,
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  item: { flexDirection: 'row', gap: spacing.s },
  itemText: { flex: 1 },
});
