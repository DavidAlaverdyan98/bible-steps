import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';

import { env } from '@/config/env';
import {
  acceptConsent,
  cancelConsent,
  deleteOtherAccountsLessons,
  signIn,
  unsavedBeforeCancel,
  unsavedFromOtherAccounts,
} from '@/features/account/accountFlow';
import { accountDeps, appleAvailable } from '@/features/account/appAccount';
import { SignUpScreen, type SignUpMode } from '@/features/account/SignUpScreen';
import { log } from '@/lib/log';
import { err } from '@/lib/result';
import { useSettings } from '@/state/settings';

const MODES: readonly SignUpMode[] = ['sign_up', 'sign_in', 'consent'];

/** Where to go once signed in: Home, or the rest of onboarding on a new phone. */
function done() {
  router.replace(useSettings.getState().onboardingDone ? '/' : '/onboarding/course');
}

export default function SignUpRoute() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode = MODES.find((m) => m === params.mode) ?? 'sign_up';
  const [apple, setApple] = useState(false);
  useEffect(() => {
    void appleAvailable().then(setApple);
  }, []);
  const deps = accountDeps();
  const unavailable = () => Promise.resolve(err({ kind: 'not_configured' as const }));

  return (
    <SignUpScreen
      mode={mode}
      appleShown={apple}
      privacyUrl={env.privacyUrl}
      termsUrl={env.termsUrl}
      onProvider={(provider) =>
        deps ? signIn(deps, provider, mode === 'sign_in' ? 'sign_in' : 'sign_up') : unavailable()
      }
      onAccept={() => (deps ? acceptConsent(deps) : unavailable())}
      onCancel={async () => {
        if (deps) await cancelConsent(deps);
        router.replace(useSettings.getState().onboardingDone ? '/' : '/onboarding');
      }}
      onOpenLink={(url) => {
        WebBrowser.openBrowserAsync(url).catch(() =>
          log.warn('A document link could not be opened'),
        );
      }}
      onDone={done}
      otherAccountsLessons={() => (deps ? unsavedFromOtherAccounts(deps) : 0)}
      onDeleteOtherAccountsLessons={() => {
        if (deps) deleteOtherAccountsLessons(deps);
      }}
      unsavedBeforeCancel={() => (deps ? unsavedBeforeCancel(deps) : 0)}
    />
  );
}
