import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HostInstance } from 'react-native';

import { shouldOfferReminders } from '@/domain/reminders.ts';
import type { SessionResult } from '@/domain/types.ts';
import { formatTime } from '@/i18n/format';
import { askNotificationPermission } from '@/lib/notifications';
import { useContentLanguage, useMyResults } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

/**
 * S17 (R21, D66): after a finished lesson on the second day with lessons, once: "Want a gentle
 * reminder…?" Yes asks the system permission; Not now (or back) never asks again.
 */
export function ReminderOffer({ result }: { result: SessionResult }) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const results = useMyResults();
  const reminders = useSettings((s) => s.reminders);
  const [offer] = useState(
    () =>
      result.kind === 'lesson' &&
      shouldOfferReminders(
        results.filter((r) => r.kind === 'lesson').map((r) => r.localDate),
        reminders.asked,
      ),
  );
  const [asking, setAsking] = useState(false);
  const yesRef = useRef<HostInstance>(null);

  const notNow = () => useSettings.getState().markRemindersAsked();
  const yes = () => {
    setAsking(true);
    void askNotificationPermission().then((allowed) => {
      if (allowed) useSettings.getState().setRemindersEnabled(true);
      else notNow();
    });
  };

  return (
    <Sheet visible={offer && !reminders.asked} onRequestClose={notNow} focusRef={yesRef}>
      <Text variant="heading" accessibilityRole="header">
        {t('reminders.offerTitle', { time: formatTime(reminders.time, lang) })}
      </Text>
      <Text color="textMuted">{t('reminders.offerNote')}</Text>
      <Button
        ref={yesRef}
        label={t('reminders.offerYes')}
        onPress={yes}
        disabled={asking}
        fullWidth
      />
      <Button label={t('reminders.offerNo')} variant="secondary" onPress={notNow} fullWidth />
    </Sheet>
  );
}
