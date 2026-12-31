import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  FAKE_OFFER_STATES,
  FAKE_OUTCOMES,
  FAKE_RESTORE,
  FAKE_SUPPORT_STATES,
  TEST_SOURCE_MARKER,
  useFakeSupport,
} from '@/features/support/fakeSupportSource';
import { useSupportEnabled, useSupportFlagOverride } from '@/features/support/useSupport';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ListItem } from '@/ui/ListItem';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

const STATE_LABEL = (t: TFunction) => ({
  none: t('dev.supportNone'),
  active: t('dev.supportActive'),
  cancelled: t('dev.supportCancelled'),
  ended: t('dev.supportEnded'),
});
const OFFERS_LABEL = (t: TFunction) => ({
  ready: t('dev.supportOffersReady'),
  loading: t('dev.supportOffersLoading'),
  offline: t('dev.supportOffersOffline'),
  unavailable: t('dev.supportOffersUnavailable'),
});
const OUTCOME_LABEL = (t: TFunction) => ({
  success: t('dev.supportOutcomeSuccess'),
  cancelled: t('dev.supportOutcomeCancelled'),
  pending: t('dev.supportOutcomePending'),
  failed: t('dev.supportOutcomeFailed'),
  offline: t('dev.supportOutcomeOffline'),
  other_account: t('dev.supportOutcomeOtherAccount'),
});
const RESTORE_LABEL = (t: TFunction) => ({
  restored: t('dev.supportRestoreRestored'),
  nothing: t('dev.supportRestoreNothing'),
  offline: t('dev.supportRestoreOffline'),
  failed: t('dev.supportRestoreFailed'),
});

function Choice<T extends string>({
  title,
  values,
  labels,
  value,
  onPick,
}: {
  title: string;
  values: readonly T[];
  labels: Record<T, string>;
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <>
      <Text variant="label">{title}</Text>
      <View style={styles.row}>
        {values.map((id) => (
          <Button
            key={id}
            label={labels[id]}
            variant={value === id ? 'primary' : 'secondary'}
            onPress={() => onPick(id)}
          />
        ))}
      </View>
    </>
  );
}

/**
 * D92, development builds only (Metro bundles SupportDevPanel.empty.tsx elsewhere): support and
 * this phone's store are on by default; turn either off for this run, choose the test payment
 * source or the real store, and pick the test data and what the fake store answers next.
 */
export function SupportDevPanel() {
  const { t } = useTranslation();
  const enabled = useSupportEnabled();
  const storeOverride = useSupportFlagOverride((s) => s.storeOverride);
  const fake = useFakeSupport();
  const fakeStore = useSupportFlagOverride((s) => s.fakeStore);
  return (
    <Card>
      <View style={styles.stack} testID={TEST_SOURCE_MARKER}>
        <Text variant="heading">{t('dev.support')}</Text>
        <ListItem
          title={t('dev.supportFlag')}
          toggle={{ value: enabled, onChange: (on) => useSupportFlagOverride.getState().set(on) }}
        />
        <ListItem
          title={t('dev.supportStore')}
          toggle={{
            value: storeOverride ?? true,
            onChange: (on) => useSupportFlagOverride.getState().setStore(on),
          }}
        />
        <ListItem
          title={t('dev.supportFakeStore')}
          toggle={{
            value: fakeStore,
            onChange: (on) => useSupportFlagOverride.setState({ fakeStore: on }),
          }}
        />
        <Choice
          title={t('dev.supportState')}
          values={FAKE_SUPPORT_STATES}
          labels={STATE_LABEL(t)}
          value={fake.state}
          onPick={(state) => useFakeSupport.setState({ state })}
        />
        <ListItem
          title={t('dev.supportPlanStore')}
          toggle={{
            value: fake.planStore === 'other',
            onChange: (on) => useFakeSupport.setState({ planStore: on ? 'other' : 'this' }),
          }}
        />
        <Choice
          title={t('dev.supportOffers')}
          values={FAKE_OFFER_STATES}
          labels={OFFERS_LABEL(t)}
          value={fake.offers}
          onPick={(offers) => useFakeSupport.setState({ offers })}
        />
        <ListItem
          title={t('dev.supportLongPrices')}
          toggle={{
            value: fake.prices === 'long',
            onChange: (on) => useFakeSupport.setState({ prices: on ? 'long' : 'usd' }),
          }}
        />
        <Choice
          title={t('dev.supportOutcome')}
          values={FAKE_OUTCOMES}
          labels={OUTCOME_LABEL(t)}
          value={fake.outcome}
          onPick={(outcome) => useFakeSupport.setState({ outcome })}
        />
        <Choice
          title={t('dev.supportRestore')}
          values={FAKE_RESTORE}
          labels={RESTORE_LABEL(t)}
          value={fake.restore}
          onPick={(restore) => useFakeSupport.setState({ restore })}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.s },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
});
