import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { TextLink } from '@/ui/TextLink';
import { spacing } from '@/ui/tokens';

import type { PurchaseError, RestoreResult, SupportOffers } from './supportSource';

/** What the screen says after a purchase or "Restore purchases" that didn't end in a thank-you. */
export type Message =
  { kind: 'purchase'; error: PurchaseError } | { kind: 'restore'; result: RestoreResult };

const PURCHASE_TEXT = {
  cancelled: 'support.resultCancelled',
  pending: 'support.resultPending',
  failed: 'support.resultFailed',
  offline: 'support.resultOffline',
  other_account: 'support.resultOtherAccount',
  unconfirmed: 'support.resultUnconfirmed',
} as const;
const RESTORE_TEXT = {
  restored: 'support.restoreDone',
  nothing: 'support.restoreNothing',
  offline: 'support.resultOffline',
  failed: 'support.restoreFailed',
} as const;

/** Read aloud as soon as it appears. A cancelled payment is not an error: no red. */
export function ResultLine({ message, storeName }: { message: Message; storeName: string }) {
  const { t } = useTranslation();
  const key =
    message.kind === 'purchase' ? PURCHASE_TEXT[message.error] : RESTORE_TEXT[message.result];
  const problem =
    (message.kind === 'purchase' &&
      ['failed', 'offline', 'other_account', 'unconfirmed'].includes(message.error)) ||
    (message.kind === 'restore' && ['failed', 'offline'].includes(message.result));
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      align="center"
      color={problem ? 'errorText' : 'text'}
    >
      {t(key, { store: storeName })}
    </Text>
  );
}

/** Loading, offline or not available: what shows instead of the amounts. */
export function OffersStatus({
  state,
  onReload,
}: {
  /** not_sold: the store answered, but sells nothing of this kind here (D92). */
  state: Exclude<SupportOffers['state'], 'ready'> | 'not_sold';
  onReload: () => void;
}) {
  const { t } = useTranslation();
  const text = {
    loading: 'support.loadingPrices',
    offline: 'support.offline',
    // D106: the store couldn't give the prices (not from this store, no payment module, an error).
    unavailable: 'support.storeFailed',
    not_sold: 'support.unavailable',
  } as const;
  return (
    <SceneCard>
      <View style={styles.stack}>
        <Text align="center" accessibilityLiveRegion="polite">
          {t(text[state])}
        </Text>
        {/* D106: whatever kept the prices away (no network, the store), the person can try again. */}
        {state === 'offline' || state === 'unavailable' ? (
          <Button label={t('support.tryAgain')} variant="secondary" onPress={onReload} />
        ) : null}
      </View>
    </SceneCard>
  );
}

/** Terms, privacy policy and "Restore purchases" (both stores ask for them). */
export function SupportLinks({
  termsUrl,
  privacyUrl,
  onOpenLink,
  onRestore,
  restoring,
  disabled,
}: {
  termsUrl: string | undefined;
  privacyUrl: string | undefined;
  onOpenLink: (url: string) => void;
  onRestore: () => void;
  restoring: boolean;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.links}>
      <TextLink
        label={t('support.restore')}
        role="button"
        onPress={onRestore}
        busy={restoring}
        disabled={disabled}
      />
      {termsUrl || privacyUrl ? (
        <View style={styles.row}>
          {termsUrl ? (
            <TextLink label={t('support.terms')} onPress={() => onOpenLink(termsUrl)} />
          ) : null}
          {privacyUrl ? (
            <TextLink label={t('support.privacy')} onPress={() => onOpenLink(privacyUrl)} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.s, alignItems: 'center' },
  // Restore on its own line; Terms and Privacy side by side, wrapping to two lines if needed.
  links: { alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.m },
});
