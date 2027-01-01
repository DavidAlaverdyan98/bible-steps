import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui/Button';
import { ListItem } from '@/ui/ListItem';
import { Screen } from '@/ui/Screen';
import { HeroSheet } from '@/ui/HeroSheet';
import { Text } from '@/ui/Text';

import { DeleteAccount, type DeleteAccountProps } from './DeleteAccount';
import { LoseUnsavedSheet } from './LoseUnsavedSheet';

export type AccountScreenProps = {
  email: string | null;
  /** D59: tries one sync, then says how many results would be lost. */
  unsavedCount: () => Promise<number>;
  signOut: () => Promise<void>;
  onSignedOut: () => void;
  /** D105: only for accounts made with email and password. */
  onChangePassword?: (() => void) | undefined;
} & DeleteAccountProps;

type Open = { kind: 'confirm' } | { kind: 'unsaved'; count: number } | null;

/** S13: who is signed in, Sign out (D59) and Delete account (R28). */
export function AccountScreen({
  email,
  unsavedCount,
  signOut,
  onSignedOut,
  onChangePassword,
  deleteAccount,
  onDeleted,
  renewingSupport = null,
  renewingHeroes = null,
}: AccountScreenProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const close = () => setOpen(null);

  const start = async () => {
    setBusy(true);
    const count = await unsavedCount();
    setBusy(false);
    setOpen(count > 0 ? { kind: 'unsaved', count } : { kind: 'confirm' });
  };
  const finish = async () => {
    setBusy(true);
    await signOut();
    setBusy(false);
    close();
    onSignedOut();
  };

  return (
    <>
      <Screen scroll>
        <Text variant="title">{t('account.accountTitle')}</Text>
        <ListItem title={email ? t('account.signedInAs', { email }) : t('account.signedIn')} />
        {onChangePassword ? (
          <Button
            label={t('account.email.changeTitle')}
            variant="secondary"
            onPress={onChangePassword}
            disabled={busy}
            fullWidth
          />
        ) : null}
        <Button
          label={t('account.signOut')}
          variant="secondary"
          onPress={() => void start()}
          loading={busy && open === null}
          fullWidth
        />
        <DeleteAccount
          deleteAccount={deleteAccount}
          onDeleted={onDeleted}
          disabled={busy}
          renewingSupport={renewingSupport}
          renewingHeroes={renewingHeroes}
        />
      </Screen>
      <HeroSheet
        visible={open?.kind === 'confirm'}
        variant="warning"
        onRequestClose={busy ? undefined : close}
        title={t('account.signOutTitle')}
        line={t('account.signOutBody')}
        primary={{ label: t('common.cancel'), onPress: close, disabled: busy }}
        secondary={{ label: t('account.signOut'), onPress: () => void finish(), loading: busy }}
      />
      <LoseUnsavedSheet
        count={open?.kind === 'unsaved' ? open.count : 0}
        onLose={() => void finish()}
        onBack={close}
        busy={busy}
      />
    </>
  );
}
