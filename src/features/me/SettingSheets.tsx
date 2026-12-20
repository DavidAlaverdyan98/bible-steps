import { useTranslation } from 'react-i18next';

import type { Lang } from '@/domain/types.ts';
import { today } from '@/lib/clock';
import { useContentLanguage } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { HeroSheet } from '@/ui/HeroSheet';

import { GoalOptions } from '../onboarding/GoalOptions';
import { LanguageOptions } from '../onboarding/LanguageOptions';
import { ReminderSettings } from '../reminders/ReminderSettings';

type SheetProps = { visible: boolean; onClose: () => void };

/** S10: the app language, switched at once (R1). Shared by Me and Settings. */
export function LanguageSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();

  const choose = (language: Lang) => {
    useSettings.getState().setUiLanguage(language);
    onClose();
  };
  return (
    <HeroSheet
      visible={visible}
      onRequestClose={onClose}
      title={t('me.language')}
      line={t('me.languageLine')}
    >
      <LanguageOptions inSheet current={lang} onChoose={choose} />
    </HeroSheet>
  );
}

/** S10: the daily goal (D1: it applies from today). Shared by Me and Settings. */
export function GoalSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation();
  const goal = useSettings((s) => s.dailyGoal);

  return (
    <HeroSheet
      visible={visible}
      onRequestClose={onClose}
      title={t('me.goal')}
      line={t('me.goalLine')}
    >
      <GoalOptions
        value={goal}
        onChange={(minutes) => {
          useSettings.getState().setDailyGoal(minutes, today());
          onClose();
        }}
      />
    </HeroSheet>
  );
}

/** S10 (R21): Me's Reminders row opens this: on or off and the time, in one sheet. */
export function ReminderSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation();

  return (
    <HeroSheet
      visible={visible}
      onRequestClose={onClose}
      title={t('me.reminders')}
      line={t('me.remindersLine')}
    >
      <ReminderSettings inline />
    </HeroSheet>
  );
}
