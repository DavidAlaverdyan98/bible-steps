import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { SupportThanksScreen } from '@/features/support/SupportThanksScreen';
import {
  supportSource,
  useSupportInfo,
  useSupportScreensOpen,
} from '@/features/support/useSupport';
import { formatPrice } from '@/i18n/format';
import { useAccount } from '@/state/account';
import { useContentLanguage } from '@/state/selectors';

/**
 * D92: the thank-you after a confirmed purchase. Like the support screen it doesn't exist with the
 * flag or the store switched off. Everything shown comes from the support data, not the link: a
 * lamp counts only if this account collected it, and a plan change shows the plan now running.
 */
export default function SupportThanksRoute() {
  const open = useSupportScreensOpen();
  const info = useSupportInfo();
  const offers = supportSource.useOffers();
  const lang = useContentLanguage();
  const username = useAccount((s) => s.username);
  const params = useLocalSearchParams<{ kind?: string; lamp?: string; changed?: string }>();
  if (!open) return <Redirect href="/me" />;
  const kind = params.kind === 'monthly' ? 'monthly' : 'once';
  const index = info.collected.findIndex((id) => id === params.lamp);
  const lamp = kind === 'monthly' && index >= 0 ? (info.collected[index] ?? null) : null;
  const plan = kind === 'monthly' && params.changed === '1' ? info.plan : null;
  const changedTo = plan
    ? ((offers.state === 'ready'
        ? offers.monthly.find((o) => o.amount === plan.amount)?.price
        : undefined) ?? formatPrice(plan.amount, plan.currency, lang))
    : null;
  return (
    <SupportThanksScreen
      kind={kind}
      username={username}
      lamp={lamp}
      firstLamp={index === 0}
      changedTo={changedTo}
      onSeeLamps={() => router.replace('/support/lamps')}
      onBackToLearning={() => router.replace('/')}
    />
  );
}
