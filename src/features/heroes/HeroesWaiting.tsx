import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';

/** D108, H7: a paid lesson that is open but whose pack is still downloading. */
export function HeroesWaiting({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <EmptyState
        line={t('people.downloadingHint')}
        mood="thinking"
        action={{ label: t('lesson.backHome'), onPress: onBack }}
      />
    </Screen>
  );
}
