import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { HeroesAccessInfo, SimAction } from '@/api/heroesApi';
import type { HeroesPlan } from '@/domain/heroesBilling.ts';
import { heroesYearlySavings, sortHeroesOffers } from '@/domain/heroesOffers.ts';
import type { VerifyOutcome } from '@/domain/supportPayments.ts';
import type { SupportStore } from '@/domain/supportPurchase.ts';
import { formatDateTime } from '@/i18n/format';
import { useContentLanguage } from '@/state/selectors';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { IconButton } from '@/ui/IconButton';
import { SceneCard } from '@/ui/SceneCard';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

import { OffersStatus, SupportLinks } from '../support/SupportParts';
import { TestPaymentNote } from '../support/TestPaymentNote';
import type { BuyOutcome, RestoreOutcome } from './heroesFlow';
import type { HeroesOffer, HeroesOffers } from './heroesSource';
import { HeroesTestControls } from './HeroesTestControls';

export type HeroesPlansProps = {
  offers: HeroesOffers;
  /** The last access the server confirmed on this phone (for this account or guest). */
  access: HeroesAccessInfo | null;
  /** The store that sells on this phone. */
  store: SupportStore;
  onBuy: (offer: HeroesOffer) => Promise<BuyOutcome>;
  onRestore: () => Promise<RestoreOutcome>;
  onReload: () => void;
  onManage: () => void;
  onOpenLink: (url: string) => void;
  termsUrl: string | undefined;
  privacyUrl: string | undefined;
  onBack: () => void;
  /** D106: the simulated store is in use (development and preview builds): say so. */
  testPayments?: boolean;
  /** D106, H9: test builds only: a store event on the test plan (change_plan uses the chosen plan). */
  onSimulate?: (action: SimAction, plan: HeroesPlan) => Promise<VerifyOutcome>;
  onForgetTest?: () => Promise<void>;
};

const PLAN_NAME = {
  monthly: 'heroes.planMonthly',
  quarterly: 'heroes.planQuarterly',
  yearly: 'heroes.planYearly',
} as const;
const PLAN_PRICE = {
  monthly: 'heroes.priceMonthly',
  quarterly: 'heroes.priceQuarterly',
  yearly: 'heroes.priceYearly',
} as const;
const RENEW = {
  monthly: 'heroes.renewMonthly',
  quarterly: 'heroes.renewQuarterly',
  yearly: 'heroes.renewYearly',
} as const;
const PERKS = [
  'heroes.perkStories',
  'heroes.perkPractice',
  'heroes.perkOffline',
  'heroes.perkFree',
] as const;

const MESSAGES = {
  active: 'heroes.done',
  pending: 'heroes.pending',
  offline: 'heroes.offline',
  claimed: 'heroes.claimed',
  other_account: 'heroes.otherAccount',
  resolve_billing: 'heroes.resolveBilling',
  manage_other_store: 'heroes.otherStore',
  restore: 'heroes.restoreHint',
  unavailable: 'heroes.failed',
  failed: 'heroes.failed',
  restored: 'heroes.restored',
  nothing: 'heroes.restoreNothing',
} as const satisfies Partial<Record<BuyOutcome | RestoreOutcome, string>>;

/**
 * D108, H8: the Bible Heroes plans. Monthly is chosen first; prices are the store's own text; the
 * yearly saving shows only when it is real (same currency, against twelve monthly payments). No
 * countdowns or pressure: easy to close, with how to cancel, Restore, Terms and Privacy.
 */
export function HeroesPlansScreen(props: HeroesPlansProps) {
  const { offers, access, store } = props;
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const { colors, road } = useTheme();
  const [chosen, setChosen] = useState<HeroesPlan>('monthly');
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // D106: test controls only next to the test payment label.
  const simulate = props.testPayments ? props.onSimulate : undefined;
  const forgetTest = props.testPayments ? props.onForgetTest : undefined;
  const storeName = t(store === 'google' ? 'support.storeGoogle' : 'support.storeApple');
  const list = offers.state === 'ready' ? sortHeroesOffers(offers.offers) : [];
  const offer = list.find((o) => o.plan === chosen) ?? list[0] ?? null;
  const monthly = list.find((o) => o.plan === 'monthly')?.amount ?? null;
  const yearly = list.find((o) => o.plan === 'yearly')?.amount ?? null;
  const savings = monthly && yearly ? heroesYearlySavings(monthly, yearly) : null;

  const open = access?.accessUntil != null;
  const otherStore = open && access.store !== store;
  const current = open && access.store === store ? access.plan : null;

  const say = (outcome: BuyOutcome | RestoreOutcome) => {
    const key = outcome in MESSAGES ? MESSAGES[outcome as keyof typeof MESSAGES] : null;
    setMessage(key ? t(key, { store: storeName }) : null);
  };
  const buy = async () => {
    if (!offer) return;
    setMessage(null);
    setBusy('buy');
    say(await props.onBuy(offer));
    setBusy(null);
  };
  const restore = async () => {
    setMessage(null);
    setBusy('restore');
    say(await props.onRestore());
    setBusy(null);
  };

  const footer =
    offer && !otherStore ? (
      <View style={styles.footer}>
        <Button
          label={
            current === offer.plan
              ? t('heroes.current')
              : current
                ? t('heroes.changeTo', { plan: t(PLAN_NAME[offer.plan]) })
                : t('heroes.buy', { price: offer.price })
          }
          onPress={() => void buy()}
          disabled={current === offer.plan || busy !== null}
          loading={busy === 'buy'}
          fullWidth
        />
        <Text variant="caption" color="textMuted" align="center">
          {t(RENEW[offer.plan], { price: offer.price, store: storeName })}
        </Text>
      </View>
    ) : undefined;

  return (
    <Screen scroll background={road.sky} footer={footer}>
      <View style={styles.top}>
        <IconButton icon="arrow-back" label={t('courses.back')} onPress={props.onBack} />
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>
          {t('heroes.screenTitle')}
        </Text>
      </View>
      <View style={styles.center}>
        <Hero mood={offers.state === 'loading' ? 'thinking' : 'idle'} size="m" />
      </View>
      <Text variant="title" align="center">
        {t('heroes.heading')}
      </Text>
      <Text color="textMuted" align="center">
        {t('heroes.intro')}
      </Text>
      {props.testPayments ? <TestPaymentNote /> : null}
      <SceneCard>
        <View style={styles.stack}>
          {PERKS.map((key) => (
            <View key={key} style={styles.perk}>
              <Ionicons
                name="checkmark-circle"
                size={sizes.icon}
                color={colors.success}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
              <Text style={styles.flex}>{t(key)}</Text>
            </View>
          ))}
        </View>
      </SceneCard>
      {access ? (
        <CurrentPlan access={access} storeName={storeName} lang={lang} onManage={props.onManage} />
      ) : null}
      {otherStore ? (
        <Text align="center">
          {t('heroes.otherStore', {
            store: t(access.store === 'google' ? 'support.storeGoogle' : 'support.storeApple'),
          })}
        </Text>
      ) : offers.state === 'ready' && list.length > 0 ? (
        <View accessibilityRole="radiogroup" style={styles.stack}>
          {list.map((o) => {
            const selected = o.plan === offer?.plan;
            const price = t(PLAN_PRICE[o.plan], { price: o.price });
            const save =
              o.plan === 'yearly' && savings !== null
                ? t('heroes.save', { percent: savings })
                : null;
            return (
              <Pressable
                key={o.plan}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={[t(PLAN_NAME[o.plan]), price, save].filter(Boolean).join(', ')}
                onPress={() => {
                  setChosen(o.plan);
                  setMessage(null);
                }}
                style={[
                  styles.plan,
                  {
                    backgroundColor: selected ? colors.primarySoft : colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={sizes.icon}
                  color={selected ? colors.primary : colors.textMuted}
                />
                <View style={styles.flex}>
                  <Text variant="label">{t(PLAN_NAME[o.plan])}</Text>
                  <Text>{price}</Text>
                </View>
                {save ? <Badge label={save} tone="info" /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <OffersStatus
          state={offers.state === 'ready' ? 'unavailable' : offers.state}
          onReload={props.onReload}
        />
      )}
      {message ? (
        <Text align="center" accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
      {simulate && forgetTest ? (
        <HeroesTestControls
          onSimulate={(action) => simulate(action, offer?.plan ?? chosen)}
          onForget={forgetTest}
        />
      ) : null}
      <Text variant="caption" color="textMuted" align="center">
        {t('heroes.howToCancel', { store: storeName })}
      </Text>
      <Text variant="caption" color="textMuted" align="center">
        {t('heroes.signInNote')}
      </Text>
      <SupportLinks
        termsUrl={props.termsUrl}
        privacyUrl={props.privacyUrl}
        onOpenLink={props.onOpenLink}
        onRestore={() => void restore()}
        restoring={busy === 'restore'}
        disabled={busy !== null}
      />
    </Screen>
  );
}

/** The plan this phone knows about: its state in words, the next change and the store's page. */
function CurrentPlan({
  access,
  storeName,
  lang,
  onManage,
}: {
  access: HeroesAccessInfo;
  storeName: string;
  lang: ReturnType<typeof useContentLanguage>;
  onManage: () => void;
}) {
  const { t } = useTranslation();
  const plan = t(PLAN_NAME[access.plan]);
  const date = (iso: string | null) => (iso ? formatDateTime(iso, lang) : '');
  const line =
    access.status === 'active'
      ? t('heroes.statusActive', { plan, date: date(access.paidUntil) })
      : access.status === 'cancelled' && access.accessUntil
        ? t('heroes.statusCancelled', { plan, date: date(access.accessUntil) })
        : access.status === 'grace_period'
          ? t('heroes.statusGrace', {
              plan,
              date: date(access.graceUntil ?? access.accessUntil),
              store: storeName,
            })
          : access.status === 'on_hold'
            ? t('heroes.statusOnHold', { plan, store: storeName })
            : access.status === 'pending'
              ? t('heroes.statusPending')
              : t('heroes.statusEnded');
  const running = access.accessUntil !== null || access.status === 'on_hold';
  return (
    <SceneCard>
      <View style={styles.stack}>
        <Text variant="label" accessibilityRole="header">
          {t('heroes.yourPlan')}
        </Text>
        <Text>{line}</Text>
        {access.nextPlan && access.nextPlan !== access.plan ? (
          <Text color="textMuted">
            {t('heroes.nextPlan', { plan: t(PLAN_NAME[access.nextPlan]) })}
          </Text>
        ) : null}
        {running ? (
          <Button
            label={t('heroes.manage', { store: storeName })}
            variant="secondary"
            onPress={onManage}
          />
        ) : null}
      </View>
    </SceneCard>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  flex: { flex: 1 },
  center: { alignItems: 'center' },
  stack: { gap: spacing.s },
  perk: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.s },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    minHeight: sizes.touchTarget,
    padding: spacing.m,
    borderRadius: radius.m,
    borderWidth: borderWidth.thin,
  },
  footer: { gap: spacing.s },
});
