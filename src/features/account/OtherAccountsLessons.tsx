import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { HostInstance } from 'react-native';

import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export type OtherAccountsLessonsProps = {
  /** How many unsaved lessons from other accounts are on this phone; 0 hides the sheet. */
  count: number;
  onDelete: () => void;
  onKeep: () => void;
};

/**
 * D63: after sign-in, lessons kept from another account are never sent to this one; the person
 * may delete them. Kept, they stay unsent and hidden, and the next sign-in asks again.
 */
export function OtherAccountsLessons({ count, onDelete, onKeep }: OtherAccountsLessonsProps) {
  const { t } = useTranslation();
  const keepRef = useRef<HostInstance>(null);
  return (
    <Sheet visible={count > 0} onRequestClose={onKeep} focusRef={keepRef}>
      <Text variant="heading" accessibilityRole="header">
        {t('account.otherLessons', { count })}
      </Text>
      <Button
        label={t('account.otherLessonsDelete', { count })}
        variant="danger"
        onPress={onDelete}
        fullWidth
      />
      <Button
        ref={keepRef}
        label={t('account.otherLessonsKeep', { count })}
        variant="secondary"
        onPress={onKeep}
        fullWidth
      />
    </Sheet>
  );
}
