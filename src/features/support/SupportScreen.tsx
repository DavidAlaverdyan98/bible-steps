import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  DEFAULT_AMOUNT,
  monthlyAction,
  needsConfirmation,
  planChange,
  type PlanChange,
} from '@/domain/supportOffers.ts';
import type { PurchaseKind, SupportStore } from '@/domain/supportPurchase.ts';
import { formatPrice } from '@/i18n/format';
import { useContentLanguage } from '@/state/selectors';
import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { HeroSheet } from '@/ui/HeroSheet';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { spacing } from '@/ui/tokens';

import { AmountGrid, KindSwitch } from './AmountChoice';
import { OffersStatus, ResultLine, SupportLinks, type Message } from './SupportParts';
import { OnceNote, OtherStoreCard, PerksCard } from './SupportNotes';
import { TestPaymentNote } from './TestPaymentNote';
import type {
  PurchaseDone,
  PurchaseResult,
  RestoreResult,
  SupportInfo,
  SupportOffer,
  SupportOffers,
} from './supportSource';

export type SupportScreenProps = {
  info: SupportInfo;
  offers: SupportOffers;
  /** The store that sells on this phone. */
  store: SupportStore;
  onBuy: (offer: SupportOffer) => Promise<PurchaseResult>;
  onRestore: () => Promise<RestoreResult>;
  onReload: () => void;
  /** After the server confirmed a purchase: the thank-you screen. */
  onDone: (done: PurchaseDone, offer: SupportOffer, change: PlanChange | null) => void;
  onOpenLink: (url: string) => void;
  termsUrl: string | undefined;
  privacyUrl: string | undefined;
  onBack: () => void;
  /** D106: the test payment source is in use (preview and development builds): say so. */
  testPayments?: boolean;
};

const CHANGE_NOTES = {
  next_payment: 'support.changeNote',
  now_refund: 'support.changeNoteUpgrade',
  next_renewal: 'support.changeNoteDowngrade',
} as const;

/**
 * D92, the support screen (docs/sketches/support/screens/Support*.png): monthly or once, the
 * amount, what it gives, and how to cancel. Prices are the store's own text. Opened only from Me
 * and My lamps, never during a lesson.
 */
export function SupportScreen(props: SupportScreenProps) {
  const { info, offers, store } = props;
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const road = useRoadColors();
  const planHere = info.plan?.store === store ? info.plan.amount : null;
  const [kind, setKind] = useState<PurchaseKind>('monthly');
  const [amount, setAmount] = useState<Record<PurchaseKind, number>>({
    monthly: planHere ?? DEFAULT_AMOUNT.monthly,
    once: DEFAULT_AMOUNT.once,
  });
  const [confirm, setConfirm] = useState<SupportOffer | null>(null);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  const storeName = t(store === 'google' ? 'support.storeGoogle' : 'support.storeApple');
  const ready = offers.state === 'ready' ? offers : null;
  const list = ready ? (kind === 'monthly' ? ready.monthly : ready.once) : [];
  // D92: the chosen amount, else the usual one, else the first the store sells (a store may not
  // sell every amount yet). Null only when it sells none of this kind.
  const offer =
    list.find((o) => o.amount === amount[kind]) ??
    list.find((o) => o.amount === DEFAULT_AMOUNT[kind]) ??
    list[0] ??
    null;
  const action =
    kind === 'monthly'
      ? monthlyAction({
          status: info.status,
          plan: info.plan,
          phoneStore: store,
          amount: offer?.amount ?? amount.monthly,
        })
      : 'buy';

  // A plan change in this store: when the new amount starts (D92).
  const changeOf = (to: number): PlanChange | null =>
    planHere !== null &&
    monthlyAction({ status: info.status, plan: info.plan, phoneStore: store, amount: to }) ===
      'change'
      ? planChange(store, planHere, to)
      : null;

  const buy = async (chosen: SupportOffer) => {
    const change = chosen.kind === 'monthly' ? changeOf(chosen.amount) : null;
    setConfirm(null);
    setMessage(null);
    setBusy('buy');
    const result = await props.onBuy(chosen);
    setBusy(null);
    if (result.ok) props.onDone(result.value, chosen, change);
    else setMessage({ kind: 'purchase', error: result.error });
  };
  const restore = async () => {
    setMessage(null);
    setBusy('restore');
    const result = await props.onRestore();
    setBusy(null);
    setMessage({ kind: 'restore', result });
  };
  const press = () => {
    if (!offer) return;
    if (needsConfirmation(offer.amount)) setConfirm(offer);
    else void buy(offer);
  };

  // The plan that runs through the other store, priced as this store sells the same amount.
  const otherPlan = action === 'other_store' && info.plan ? info.plan : null;
  const otherPrice = otherPlan
    ? (ready?.monthly.find((o) => o.amount === otherPlan.amount)?.price ??
      formatPrice(otherPlan.amount, otherPlan.currency, lang))
    : '';
  const buttonLabel = !offer
    ? ''
    : kind === 'once'
      ? t('support.buyOnce', { price: offer.label })
      : action === 'change'
        ? t('support.changePlan', { price: offer.label })
        : action === 'current'
          ? t('support.currentPlan')
          : t('support.buyMonthly', { price: offer.label });
  const footer =
    ready && offer && action !== 'other_store' ? (
      <View style={styles.footer}>
        <Button
          label={buttonLabel}
          onPress={press}
          disabled={action === 'current' || busy !== null}
          loading={busy === 'buy'}
          fullWidth
        />
        <Text variant="caption" color="textMuted" align="center">
          {kind === 'once'
            ? t('support.oncePayNote', { price: offer.price, store: storeName })
            : action === 'change'
              ? t(CHANGE_NOTES[planChange(store, planHere ?? 0, offer.amount)], {
                  store: storeName,
                })
              : t('support.renewNote', { price: offer.price, store: storeName })}
        </Text>
      </View>
    ) : undefined;

  return (
    <Screen scroll background={road.sky} footer={footer}>
      <View style={styles.top}>
        <IconButton icon="arrow-back" label={t('me.back')} onPress={props.onBack} />
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>
          {t('support.screenTitle')}
        </Text>
      </View>
      <View style={styles.hero}>
        <Hero mood={offers.state === 'loading' ? 'thinking' : 'idle'} size="m" />
      </View>
      <Text variant="title" align="center">
        {t(kind === 'monthly' ? 'support.monthlyHeading' : 'support.onceHeading')}
      </Text>
      <Text color="textMuted" align="center">
        {t('support.intro')}
      </Text>
      {props.testPayments ? <TestPaymentNote /> : null}
      <KindSwitch
        kind={kind}
        onChange={(k) => {
          setKind(k);
          setMessage(null);
        }}
      />
      {offers.state === 'ready' ? (
        <>
          {otherPlan ? (
            <OtherStoreCard
              price={otherPrice}
              store={t(otherPlan.store === 'google' ? 'support.storeGoogle' : 'support.storeApple')}
              device={t(
                otherPlan.store === 'google' ? 'support.deviceGoogle' : 'support.deviceApple',
              )}
            />
          ) : list.length === 0 ? (
            <OffersStatus
              // D106: nothing at all came back is a store problem ("Try again"); one kind missing
              // (e.g. gifts only) is what this store sells here.
              state={
                ready && ready.monthly.length + ready.once.length === 0 ? 'unavailable' : 'not_sold'
              }
              onReload={props.onReload}
            />
          ) : (
            <AmountGrid
              offers={list}
              selected={offer?.amount ?? amount[kind]}
              current={kind === 'monthly' ? planHere : null}
              columns={kind === 'monthly' ? 4 : 3}
              onSelect={(a) => {
                setAmount((prev) => ({ ...prev, [kind]: a }));
                setMessage(null);
              }}
            />
          )}
          {list.length === 0 && !otherPlan ? null : kind === 'monthly' ? (
            <PerksCard />
          ) : (
            <OnceNote />
          )}
        </>
      ) : (
        <OffersStatus state={offers.state} onReload={props.onReload} />
      )}
      {message ? <ResultLine message={message} storeName={storeName} /> : null}
      <SupportLinks
        termsUrl={props.termsUrl}
        privacyUrl={props.privacyUrl}
        onOpenLink={props.onOpenLink}
        onRestore={() => void restore()}
        restoring={busy === 'restore'}
        disabled={busy !== null}
      />
      <HeroSheet
        visible={confirm !== null}
        onRequestClose={() => setConfirm(null)}
        title={
          confirm
            ? t(
                confirm.kind === 'monthly'
                  ? 'support.confirmMonthlyTitle'
                  : 'support.confirmOnceTitle',
                {
                  price: confirm.label,
                },
              )
            : ''
        }
        line={
          confirm
            ? t(
                confirm.kind === 'monthly'
                  ? 'support.confirmMonthlyBody'
                  : 'support.confirmOnceBody',
                {
                  price: confirm.price,
                  store: storeName,
                },
              )
            : null
        }
        primary={{
          label: confirm
            ? t(
                confirm.kind === 'monthly' ? 'support.confirmMonthlyYes' : 'support.confirmOnceYes',
                {
                  price: confirm.label,
                },
              )
            : '',
          onPress: () => {
            if (confirm) void buy(confirm);
          },
        }}
        secondary={{ label: t('support.chooseAnother'), onPress: () => setConfirm(null) }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  flex: { flex: 1 },
  hero: { alignItems: 'center' },
  footer: { gap: spacing.s },
});
