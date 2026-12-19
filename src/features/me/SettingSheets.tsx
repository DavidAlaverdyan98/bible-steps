import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { HostInstance } from 'react-native';

import type { Lang } from '@/domain/types.ts';
import { today } from '@/lib/clock';
import { useContentLanguage } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

import { GoalOptions } from '../onboarding/GoalOptions';
import { LanguageOptions } from '../onboarding/LanguageOptions';
import { ReminderSettings } from '../reminders/ReminderSettings';

type SheetProps = { visible: boolean; onClose: () => void };

/** S10: the app language, switched at once (R1). Shared by Me and Settings. */
export function LanguageSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const closeRef = useRef<HostInstance>(null);
  const choose = (language: Lang) => {
    useSettings.getState().setUiLanguage(language);
    onClose();
  };
  return (
    <Sheet visible={visible} onRequestClose={onClose} focusRef={closeRef}>
      <Text variant="heading" accessibilityRole="header">
        {t('me.language')}
      </Text>
      <LanguageOptions current={lang} onChoose={choose} />
      <Button
        ref={closeRef}
        label={t('common.close')}
        variant="ghost"
        onPress={onClose}
        fullWidth
      />
    </Sheet>
  );
}

/** S10: the daily goal (D1: it applies from today). Shared by Me and Settings. */
export function GoalSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation();
  const goal = useSettings((s) => s.dailyGoal);
  const closeRef = useRef<HostInstance>(null);
  return (
    <Sheet visible={visible} onRequestClose={onClose} focusRef={closeRef}>
      <Text variant="heading" accessibilityRole="header">
        {t('me.goal')}
      </Text>
      <GoalOptions
        value={goal}
        onChange={(minutes) => {
          useSettings.getState().setDailyGoal(minutes, today());
          onClose();
        }}
      />
      <Button
        ref={closeRef}
        label={t('common.close')}
        variant="ghost"
        onPress={onClose}
        fullWidth
      />
    </Sheet>
  );
}

/** S10 (R21): Me's Reminders row opens this: on or off and the time, in one sheet. */
export function ReminderSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation();
  const closeRef = useRef<HostInstance>(null);
  return (
    <Sheet visible={visible} onRequestClose={onClose} focusRef={closeRef}>
      <Text variant="heading" accessibilityRole="header">
        {t('me.reminders')}
      </Text>
      <ReminderSettings inline />
      <Button
        ref={closeRef}
        label={t('common.close')}
        variant="ghost"
        onPress={onClose}
        fullWidth
      />
    </Sheet>
  );
}
