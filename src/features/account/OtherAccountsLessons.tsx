import { useTranslation } from 'react-i18next';

import { HeroSheet } from '@/ui/HeroSheet';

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
  return (
    <HeroSheet
      visible={count > 0}
      variant="danger"
      onRequestClose={onKeep}
      title={t('account.otherLessons', { count })}
      line={t('account.otherLessonsLine')}
      primary={{ label: t('account.otherLessonsKeep', { count }), onPress: onKeep }}
      secondary={{
        label: t('account.otherLessonsDelete', { count }),
        destructive: true,
        onPress: onDelete,
      }}
    />
  );
}
