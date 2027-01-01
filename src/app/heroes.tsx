import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { env } from '@/config/env';
import { storeForPlatform } from '@/domain/supportOffers.ts';
import { appHeroes, heroesSource } from '@/features/heroes/appHeroes';
import { HeroesPlansScreen } from '@/features/heroes/HeroesPlansScreen';
import { testHeroesStore } from '@/features/support/devSupport';
import { useHeroesOffers } from '@/features/heroes/useHeroesOffers';
import { log } from '@/lib/log';
import { useAccount } from '@/state/account';
import { useHeroes } from '@/state/heroes';

/**
 * D108, H8: the Bible Heroes plans, opened from a locked lesson (a hero's page, a link, a repeat).
 * Never during a lesson. Without a store on this phone, prices show as unavailable.
 */
export default function HeroesRoute() {
  const source = heroesSource();
  const { offers, reload } = useHeroesOffers(source);
  const account = useAccount((s) => (s.consent === 'none' ? s.userId : null));
  const saved = useHeroes((s) => s);
  const access = saved.owner === account ? saved.access : null;
  const store = source?.store ?? storeForPlatform(Platform.OS) ?? 'google';
  const flow = appHeroes();
  return (
    <HeroesPlansScreen
      offers={offers}
      access={access}
      store={store}
      onBuy={(offer) => flow.buy(offer)}
      onRestore={() => flow.restore()}
      onReload={reload}
      onManage={() => {
        void source?.manage().then((opened) => {
          if (!opened) log.warn('The subscriptions page could not be opened');
        });
      }}
      onOpenLink={(url) => {
        WebBrowser.openBrowserAsync(url).catch(() =>
          log.warn('A document link could not be opened'),
        );
      }}
      termsUrl={env.termsUrl}
      privacyUrl={env.privacyUrl}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/people'))}
      testPayments={source?.kind === 'simulated'}
      onSimulate={(action, plan) => flow.simulate(action, plan)}
      onForgetTest={async () => {
        await testHeroesStore?.forget();
        await flow.refresh();
      }}
    />
  );
}
