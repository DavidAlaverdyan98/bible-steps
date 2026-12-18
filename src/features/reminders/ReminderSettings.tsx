import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Linking,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type HostInstance,
} from 'react-native';

import { reminderTimeOptions } from '@/domain/reminders.ts';
import { formatTime } from '@/i18n/format';
import { askNotificationPermission } from '@/lib/notifications';
import { log } from '@/lib/log';
import { useContentLanguage } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { ListItem } from '@/ui/ListItem';
import { OptionCard } from '@/ui/OptionCard';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { useNotificationPermission } from './useNotificationPermission';

const TIMES = reminderTimeOptions();

/** S10, Step 3 (R21): Reminders on or off, and their time (default 19:00). */
export function ReminderSettings() {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const reminders = useSettings((s) => s.reminders);
  const { permission, refresh } = useNotificationPermission();
  const [choosing, setChoosing] = useState(false);
  const closeRef = useRef<HostInstance>(null);
  const { height } = useWindowDimensions();

  const turn = (on: boolean) => {
    if (!on) {
      useSettings.getState().setRemindersEnabled(false);
      return;
    }
    void askNotificationPermission().then((allowed) => {
      refresh();
      if (allowed) useSettings.getState().setRemindersEnabled(true);
    });
  };
  const openSettings = () => {
    Linking.openSettings().catch(() => log.warn('The phone settings could not be opened'));
  };

  return (
    <View>
      <ListItem
        title={t('me.reminders')}
        subtitle={t('me.remindersNote')}
        toggle={{ value: reminders.enabled && permission !== 'denied', onChange: turn }}
      />
      {permission === 'denied' ? (
        <View style={styles.blocked}>
          <Text variant="caption" color="textMuted">
            {t('me.remindersBlocked')}
          </Text>
          <Button label={t('me.openSettings')} variant="ghost" onPress={openSettings} />
        </View>
      ) : null}
      {reminders.enabled && permission !== 'denied' ? (
        <ListItem
          title={t('me.reminderTime')}
          subtitle={formatTime(reminders.time, lang)}
          onPress={() => setChoosing(true)}
        />
      ) : null}

      <Sheet visible={choosing} onRequestClose={() => setChoosing(false)} focusRef={closeRef}>
        <Text variant="heading" accessibilityRole="header">
          {t('me.reminderTime')}
        </Text>
        <ScrollView style={{ maxHeight: height * 0.55 }}>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('me.reminderTime')}
            style={styles.list}
          >
            {TIMES.map((time, i) => (
              <OptionCard
                key={time}
                text={formatTime(time, lang)}
                position={i + 1}
                total={TIMES.length}
                state={time === reminders.time ? 'selected' : 'idle'}
                onPress={() => {
                  useSettings.getState().setReminderTime(time);
                  setChoosing(false);
                }}
              />
            ))}
          </View>
        </ScrollView>
        <Button
          ref={closeRef}
          label={t('common.close')}
          variant="ghost"
          onPress={() => setChoosing(false)}
          fullWidth
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  blocked: { gap: spacing.xs, paddingHorizontal: spacing.xs },
  list: { gap: spacing.s },
});
