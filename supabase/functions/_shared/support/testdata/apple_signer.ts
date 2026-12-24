import type { AppleVerifiers } from '../apple.ts';
import { base64UrlEncode } from '../google_auth.ts';
import { signedDataVerifier } from '../live.ts';
import { TEST_INTERMEDIATE, TEST_LEAF, TEST_LEAF_KEY, TEST_ROOT } from './test_chain.ts';

/* D92, TESTS ONLY: signs fake App Store data with the test chain, and verifiers that trust it. */

export const BUNDLE_ID = 'am.david.biblesteps';
export const APP_APPLE_ID = 1234567890;

const der = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
let key: CryptoKey | null = null;

/** A JWS like Apple's: ES256 with the certificate chain in x5c. */
export async function signJws(payload: unknown): Promise<string> {
  key ??= await crypto.subtle.importKey('jwk', TEST_LEAF_KEY, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = base64UrlEncode(JSON.stringify({ alg: 'ES256', x5c: [TEST_LEAF, TEST_INTERMEDIATE, TEST_ROOT] }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${body}`)),
  );
  return `${head}.${body}.${base64UrlEncode(sig)}`;
}

/** Verifiers that trust the test root (offline): tests only. */
export function testVerifiers(): AppleVerifiers {
  const trust = { roots: [der(TEST_ROOT)], onlineChecks: false };
  return {
    Production: signedDataVerifier('Production', BUNDLE_ID, APP_APPLE_ID, trust),
    Sandbox: signedDataVerifier('Sandbox', BUNDLE_ID, APP_APPLE_ID, trust),
  };
}

export const TEST_ROOT_DER = der(TEST_ROOT);
