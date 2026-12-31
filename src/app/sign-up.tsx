import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';

import { env } from '@/config/env';
import { facebookSignInShown } from '@/config/signInFlags';
import {
  acceptConsent,
  cancelConsent,
  deleteOtherAccountsLessons,
  signIn,
  signInLocalDev,
  unsavedBeforeCancel,
  unsavedFromOtherAccounts,
} from '@/features/account/accountFlow';
import {
  accountDeps,
  appleAvailable,
  emailAuthApi,
  facebookApi,
  googleAvailable,
} from '@/features/account/appAccount';
import type { EmailActions } from '@/features/account/EmailSignIn';
import {
  emailConfirm,
  emailResend,
  emailResetPassword,
  emailSendReset,
  emailSignIn,
  emailSignUp,
  facebookSignIn,
} from '@/features/account/emailFlow';
import { signUpNotNow } from '@/features/account/signUpGate';
import {
  LOCAL_TEST_ACCOUNTS,
  localTestCredentials,
  localTestSignInEnabled,
} from '@/features/account/localTestAccounts';
import { takePendingInvite } from '@/features/friends/friendsFlow';
import { SignUpScreen, type SignUpMode } from '@/features/account/SignUpScreen';
import { OriginalLamp } from '@/features/support/SupportLampProvider';
import { log } from '@/lib/log';
import { err } from '@/lib/result';
import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';

const MODES: readonly SignUpMode[] = ['sign_up', 'sign_in', 'consent'];

/**
 * Where to go once signed in: back to the invite that sent you here (S22, D77), else Home, or the
 * rest of onboarding on a new phone.
 */
function done() {
  const invite = takePendingInvite();
  if (invite) {
    router.dismissTo({ pathname: '/invite/[code]', params: { code: invite } });
    return;
  }
  router.replace(useSettings.getState().onboardingDone ? '/' : '/onboarding/course');
}

/**
 * D104: "Not now": back to where the person came from (Friends, an invite, Me), or Home after the
 * first lesson; the Home reminder comes a week later.
 */
function notNow(fromLesson: boolean) {
  signUpNotNow();
  takePendingInvite();
  if (!fromLesson && router.canGoBack()) router.back();
  else router.replace('/');
}

export default function SignUpRoute() {
  const params = useLocalSearchParams<{ mode?: string; from?: string }>();
  const mode = MODES.find((m) => m === params.mode) ?? 'sign_up';
  const signedOut = useAccount((s) => s.userId === null);
  const [apple, setApple] = useState(false);
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    void appleAvailable().then(setApple);
    void googleAvailable().then(setGoogle);
  }, []);
  // D77: leaving sign-up with Back forgets the remembered invite so a later sign-up won't reuse it.
  useEffect(() => () => void takePendingInvite(), []);
  const deps = accountDeps();
  const unavailable = () => Promise.resolve(err({ kind: 'not_configured' as const }));
  const flowMode = mode === 'sign_in' ? 'sign_in' : 'sign_up';
  const emailApi = emailAuthApi();
  const fbApi = facebookApi();
  // D105: email sign-in, bound to this screen's mode and the app language.
  const email: EmailActions | undefined =
    deps && emailApi
      ? {
          signUp: (address, password) =>
            emailSignUp(emailApi, address, password, useSettings.getState().uiLanguage ?? 'en'),
          confirm: (address, code, password) =>
            emailConfirm(deps, emailApi, address, code, password, flowMode),
          signIn: (address, password) => emailSignIn(deps, emailApi, address, password, flowMode),
          sendReset: (address) => emailSendReset(emailApi, address),
          reset: (address, code, password) =>
            emailResetPassword(deps, emailApi, address, code, password, flowMode),
          resend: (address, purpose) => emailResend(emailApi, address, purpose),
        }
      : undefined;
  const localOn = __DEV__ && localTestSignInEnabled(__DEV__, env.contentChannel, env.supabase);

  // D92: sign-up always shows the original lamp.
  return (
    <OriginalLamp>
      <SignUpScreen
        mode={mode}
        appleShown={apple}
        googleShown={google}
        privacyUrl={env.privacyUrl}
        termsUrl={env.termsUrl}
        onProvider={(provider) => (deps ? signIn(deps, provider, flowMode) : unavailable())}
        facebookShown={facebookSignInShown()}
        onFacebook={deps && fbApi ? () => facebookSignIn(deps, fbApi, flowMode) : undefined}
        email={email}
        now={Date.now}
        localAccounts={localOn ? LOCAL_TEST_ACCOUNTS : undefined}
        onLocalAccount={
          localOn
            ? (id) => {
                const creds = localTestCredentials(id);
                if (!deps || !creds) return unavailable();
                return signInLocalDev(deps, creds, mode === 'sign_in' ? 'sign_in' : 'sign_up');
              }
            : undefined
        }
        onAccept={() => (deps ? acceptConsent(deps) : unavailable())}
        onCancel={async () => {
          if (!deps) return unavailable();
          const outcome = await cancelConsent(deps);
          if (!outcome.ok) return outcome;
          takePendingInvite();
          router.replace(useSettings.getState().onboardingDone ? '/' : '/onboarding');
          return outcome;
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
        onNotNow={signedOut ? () => notNow(params.from === 'lesson') : undefined}
      />
    </OriginalLamp>
  );
}
