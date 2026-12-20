import { useTranslation } from 'react-i18next';

import { HeroSheet } from '@/ui/HeroSheet';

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
  return (
    <HeroSheet
      visible={count > 0}
      variant="warning"
      onRequestClose={busy ? undefined : onBack}
      title={t('account.unsavedTitle', { count })}
      line={t('account.unsavedBody')}
      primary={{ label: t('common.cancel'), onPress: onBack, disabled: busy }}
      secondary={{
        label: t('account.signOutLose'),
        destructive: true,
        onPress: onLose,
        loading: busy,
      }}
    />
  );
}
