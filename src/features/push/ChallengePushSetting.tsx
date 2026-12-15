import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { log } from '@/lib/log';
import { Button } from '@/ui/Button';
import { ListItem } from '@/ui/ListItem';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { useNotificationPermission } from '../reminders/useNotificationPermission';

export type ChallengePushSettingProps = {
  /** Saved on the server: challenge notifications off (R40). */
  muted: boolean;
  /** Saves the choice; false if it couldn't be saved (the switch goes back). */
  onChange: (on: boolean) => Promise<boolean>;
};

/** S10, Step 4 (R40): Me → Challenge notifications, on or off. */
export function ChallengePushSetting({ muted, onChange }: ChallengePushSettingProps) {
  const { t } = useTranslation();
  const { permission, refresh } = useNotificationPermission();
  // While saving, the switch shows the new choice; it goes back if saving fails.
  const [pending, setPending] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const on = pending ?? !muted;

  const turn = (next: boolean) => {
    setPending(next);
    setFailed(false);
    void onChange(next).then((saved) => {
      setPending(null);
      setFailed(!saved);
      refresh();
    });
  };
  const openSettings = () => {
    Linking.openSettings().catch(() => log.warn('The phone settings could not be opened'));
  };

  return (
    <View>
      <ListItem
        title={t('push.setting')}
        subtitle={t('push.settingNote')}
        toggle={{ value: on, onChange: turn }}
      />
      {failed ? (
        <Text
          variant="caption"
          color="textMuted"
          accessibilityLiveRegion="polite"
          style={styles.note}
        >
          {t('push.saveFailed')}
        </Text>
      ) : null}
      {on && permission === 'denied' ? (
        <View style={styles.note}>
          <Text variant="caption" color="textMuted">
            {t('me.remindersBlocked')}
          </Text>
          <Button label={t('me.openSettings')} variant="ghost" onPress={openSettings} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { gap: spacing.xs, paddingHorizontal: spacing.xs },
});
