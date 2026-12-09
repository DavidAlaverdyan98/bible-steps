import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { HostInstance } from 'react-native';

import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export type LoseUnsavedSheetProps = {
  /** Unsent lessons that would be lost; 0 hides the sheet. */
  count: number;
  onLose: () => void;
  onBack: () => void;
  /** While signing out: a spinner on the button, and the sheet can't be closed. */
  busy?: boolean;
};

/** D59: before signing out loses unsent lessons, say how many and ask (also Cancel on new terms). */
export function LoseUnsavedSheet({ count, onLose, onBack, busy = false }: LoseUnsavedSheetProps) {
  const { t } = useTranslation();
  const backRef = useRef<HostInstance>(null);
  return (
    <Sheet visible={count > 0} onRequestClose={busy ? undefined : onBack} focusRef={backRef}>
      <Text variant="heading">{t('account.unsavedTitle', { count })}</Text>
      <Text>{t('account.unsavedBody')}</Text>
      <Button
        label={t('account.signOutLose')}
        variant="danger"
        onPress={onLose}
        loading={busy}
        fullWidth
      />
      <Button
        ref={backRef}
        label={t('common.cancel')}
        variant="secondary"
        onPress={onBack}
        fullWidth
      />
    </Sheet>
  );
}
