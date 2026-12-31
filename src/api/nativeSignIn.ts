import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { env } from '@/config/env';
import { inExpoGo } from '@/lib/expoGo';
import { err, ok, type Result } from '@/lib/result';
import { log } from '@/lib/log';

import type { IdToken, Provider } from './backend';

/* The native Apple and Google sheets (Task 2.6). They only return an ID token; Supabase checks it.
   Only the email is asked for: R26 stores no name. */

export type SignInError = { kind: 'cancelled' } | { kind: 'unavailable' } | { kind: 'failed' };

/**
 * Apple sign-in only exists on iPhone (and needs iOS 13+). Not in Expo Go: there Apple signs the
 * token for Expo Go's app ID, which our server doesn't accept (D95).
 */
export async function appleAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios' || inExpoGo()) return false;
  return AppleAuthentication.isAvailableAsync().catch(() => false);
}

async function appleIdToken(): Promise<Result<IdToken, SignInError>> {
  // D56: Apple gets the SHA-256 of a random nonce; Supabase gets the raw value to compare.
  const raw = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
    if (!credential.identityToken) return err({ kind: 'failed' });
    return ok({ provider: 'apple', token: credential.identityToken, nonce: raw });
  } catch (e) {
    if ((e as { code?: unknown }).code === 'ERR_REQUEST_CANCELED')
      return err({ kind: 'cancelled' });
    log.warn('Apple sign-in failed');
    return err({ kind: 'failed' });
  }
}

type GooglePackage = typeof import('@react-native-google-signin/google-signin');

let googlePackage: GooglePackage | null | undefined;

/**
 * The Google sign-in package, loaded the first time it's needed, never at app start (D95): its
 * native module is missing in Expo Go, and loading the package without it throws. Null when this
 * app has no native module for it. Expo Go never has it; every other build should, so there a
 * missing module is logged as an error. A plain require (eslint.config.js): Jest can't run import().
 */
function loadGoogle(): GooglePackage | null {
  if (googlePackage !== undefined) return googlePackage;
  if (inExpoGo()) {
    googlePackage = null;
    return googlePackage;
  }
  try {
    googlePackage = require('@react-native-google-signin/google-signin') as GooglePackage;
  } catch {
    log.error(
      'Google sign-in is off: the native module RNGoogleSignin is missing from this build. ' +
        'Make a new development build (eas build --profile development).',
    );
    googlePackage = null;
  }
  return googlePackage;
}

/** True when this app can show the Google sign-in sheet (false in Expo Go). */
export function googleAvailable(): Promise<boolean> {
  return Promise.resolve(loadGoogle() !== null);
}

let googleConfigured = false;

/** Sets Google up once per run of the app; false when this build can't use Google. */
function configureGoogle({ GoogleSignin }: GooglePackage): boolean {
  if (!env.googleWebClientId) return false;
  // Without the iOS client ID the build has no Google URL scheme, and the sheet would crash.
  if (Platform.OS === 'ios' && !env.googleIosClientId) return false;
  if (!googleConfigured) {
    GoogleSignin.configure({
      webClientId: env.googleWebClientId,
      ...(env.googleIosClientId !== undefined && { iosClientId: env.googleIosClientId }),
    });
    googleConfigured = true;
  }
  return true;
}

async function googleIdToken(): Promise<Result<IdToken, SignInError>> {
  const google = loadGoogle();
  if (!google || !configureGoogle(google)) return err({ kind: 'unavailable' });
  const { GoogleSignin, isCancelledResponse, isErrorWithCode, isSuccessResponse, statusCodes } =
    google;
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) return err({ kind: 'cancelled' });
    if (!isSuccessResponse(response) || !response.data.idToken) return err({ kind: 'failed' });
    // D56: no nonce; the Google provider has "Skip nonce check" on.
    return ok({ provider: 'google', token: response.data.idToken });
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return err({ kind: 'unavailable' });
    }
    log.warn('Google sign-in failed');
    return err({ kind: 'failed' });
  }
}

export function nativeIdToken(provider: Provider): Promise<Result<IdToken, SignInError>> {
  return provider === 'apple' ? appleIdToken() : googleIdToken();
}

/**
 * Forgets the Google account choice, so the next sign-in can pick another. Google is set up here
 * too: after an app restart nothing has set it up yet, and signing out would be skipped. Without
 * the Google package (Expo Go) there is nothing to forget.
 */
export async function nativeSignOut(): Promise<void> {
  try {
    const google = loadGoogle();
    if (google && configureGoogle(google)) await google.GoogleSignin.signOut();
  } catch {
    // Never stops a sign-out: the phone is cleared either way.
    log.warn('Google sign-out failed');
  }
}
