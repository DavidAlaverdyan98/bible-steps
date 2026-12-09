import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type HostInstance } from 'react-native';

import { Button } from '@/ui/Button';
import { ListItem } from '@/ui/ListItem';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

import { DeleteAccount, type DeleteAccountProps } from './DeleteAccount';

export type AccountScreenProps = {
  email: string | null;
  /** D59: tries one sync, then says how many results would be lost. */
  unsavedCount: () => Promise<number>;
  signOut: () => Promise<void>;
  onSignedOut: () => void;
} & DeleteAccountProps;

type Open = { kind: 'confirm' } | { kind: 'unsaved'; count: number } | null;

/** S13: who is signed in, Sign out (D59) and Delete account (R28). */
export function AccountScreen({
  email,
  unsavedCount,
  signOut,
  onSignedOut,
  deleteAccount,
  onDeleted,
}: AccountScreenProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HostInstance>(null);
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
        <Button
          label={t('account.signOut')}
          variant="secondary"
          onPress={() => void start()}
          loading={busy && open === null}
          fullWidth
        />
        <DeleteAccount deleteAccount={deleteAccount} onDeleted={onDeleted} disabled={busy} />
      </Screen>
      <Sheet visible={open?.kind === 'confirm'} onRequestClose={close} focusRef={cancelRef}>
        <Text variant="heading">{t('account.signOutTitle')}</Text>
        <Text>{t('account.signOutBody')}</Text>
        <Button
          label={t('account.signOut')}
          onPress={() => void finish()}
          loading={busy}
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
      <Sheet visible={open?.kind === 'unsaved'} onRequestClose={close} focusRef={cancelRef}>
        <Text variant="heading">
          {t('account.unsavedTitle', { count: open?.kind === 'unsaved' ? open.count : 0 })}
        </Text>
        <Text>{t('account.unsavedBody')}</Text>
        <Button
          label={t('account.signOutLose')}
          variant="danger"
          onPress={() => void finish()}
          loading={busy}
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
    </>
  );
}
