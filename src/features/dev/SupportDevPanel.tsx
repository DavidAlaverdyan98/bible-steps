import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { FAKE_SUPPORT_STATES, useFakeSupport } from '@/features/support/fakeSupportSource';
import { useSupportEnabled, useSupportFlagOverride } from '@/features/support/useSupport';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ListItem } from '@/ui/ListItem';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

const STATE_LABEL = {
  none: 'dev.supportNone',
  active: 'dev.supportActive',
  cancelled: 'dev.supportCancelled',
  ended: 'dev.supportEnded',
} as const;

/** D92, development builds only: turn support on for this run and pick the test data. */
export function SupportDevPanel() {
  const { t } = useTranslation();
  const enabled = useSupportEnabled();
  const state = useFakeSupport((s) => s.state);
  return (
    <Card>
      <View style={styles.stack}>
        <Text variant="heading">{t('dev.support')}</Text>
        <ListItem
          title={t('dev.supportFlag')}
          toggle={{ value: enabled, onChange: (on) => useSupportFlagOverride.getState().set(on) }}
        />
        <Text variant="label">{t('dev.supportState')}</Text>
        <View style={styles.row}>
          {FAKE_SUPPORT_STATES.map((id) => (
            <Button
              key={id}
              label={t(STATE_LABEL[id])}
              variant={state === id ? 'primary' : 'secondary'}
              onPress={() => useFakeSupport.getState().setState(id)}
            />
          ))}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.s },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
});
