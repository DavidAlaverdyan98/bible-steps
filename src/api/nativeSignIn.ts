import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { env } from '@/config/env';
import { err, ok, type Result } from '@/lib/result';
import { log } from '@/lib/log';

import type { IdToken, Provider } from './backend';

/* The native Apple and Google sheets (Task 2.6). They only return an ID token; Supabase checks it.
   Only the email is asked for: R26 stores no name. */

export type SignInError = { kind: 'cancelled' } | { kind: 'unavailable' } | { kind: 'failed' };

/** Apple sign-in only exists on iPhone (and needs iOS 13+). */
export async function appleAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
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

let googleConfigured = false;

/** Sets Google up once per run of the app; false when this build can't use Google. */
function configureGoogle(): boolean {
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
  if (!configureGoogle()) return err({ kind: 'unavailable' });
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
 * too: after an app restart nothing has set it up yet, and signing out would be skipped.
 */
export async function nativeSignOut(): Promise<void> {
  try {
    if (configureGoogle()) await GoogleSignin.signOut();
  } catch {
    // Never stops a sign-out: the phone is cleared either way.
    log.warn('Google sign-out failed');
  }
}
