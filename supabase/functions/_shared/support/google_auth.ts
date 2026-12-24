import { err, ok, type Result } from '../domain/result.ts';

/* D92, Google: the server's own access token (a service account, RS256) and the check that a
   Pub/Sub push really comes from Google (an OIDC token signed by Google, for our audience and our
   push service account). WebCrypto only, no extra library.
   https://developers.google.com/identity/protocols/oauth2/service-account
   https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions */

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const enc = new TextEncoder();

export function base64UrlEncode(bytes: Uint8Array | string): string {
  const b = typeof bytes === 'string' ? enc.encode(bytes) : bytes;
  let s = '';
  for (const byte of b) s += String.fromCharCode(byte);
  return btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export function base64UrlDecode(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function pemBody(pem: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
}

export type ServiceAccount = { clientEmail: string; privateKey: string; tokenUri: string };

/** Reads GOOGLE_PLAY_SERVICE_ACCOUNT_JSON; null if it isn't a service account key. */
export function parseServiceAccount(json: string): ServiceAccount | null {
  try {
    const v = JSON.parse(json) as Record<string, unknown>;
    const clientEmail = v.client_email;
    const privateKey = v.private_key;
    const tokenUri = v.token_uri ?? 'https://oauth2.googleapis.com/token';
    if (typeof clientEmail !== 'string' || typeof privateKey !== 'string' || typeof tokenUri !== 'string') {
      return null;
    }
    return { clientEmail, privateKey, tokenUri };
  } catch {
    return null;
  }
}

const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

/** A cached access token for the Play Developer API, renewed a minute before it expires. */
export function accessTokens(
  account: ServiceAccount,
  fetchFn: Fetch,
  nowMs: () => number,
): () => Promise<string> {
  let cached: { token: string; until: number } | null = null;
  let key: CryptoKey | null = null;
  return async () => {
    if (cached && cached.until > nowMs() + 60_000) return cached.token;
    key ??= await crypto.subtle.importKey(
      'pkcs8',
      pemBody(account.privateKey),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const iat = Math.floor(nowMs() / 1000);
    const head = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = base64UrlEncode(
      JSON.stringify({ iss: account.clientEmail, scope: SCOPE, aud: account.tokenUri, iat, exp: iat + 3600 }),
    );
    const sig = new Uint8Array(
      await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${head}.${claims}`)),
    );
    const res = await fetchFn(account.tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${head}.${claims}.${base64UrlEncode(sig)}`,
      }),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error('google_token_http');
    }
    const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== 'string') throw new Error('google_token_http');
    const seconds = typeof body.expires_in === 'number' ? body.expires_in : 3600;
    cached = { token: body.access_token, until: nowMs() + seconds * 1000 };
    return cached.token;
  };
}

// ---------------------------------------------------------------------------------------------
// Pub/Sub push: Google's OIDC token.

export type Jwk = { kid: string; kty: string; n: string; e: string; alg?: string };
/** Google's current signing keys (https://www.googleapis.com/oauth2/v3/certs). */
export type KeySource = () => Promise<Jwk[]>;

export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

/** Google's keys, cached for an hour. */
export function googleKeys(fetchFn: Fetch, nowMs: () => number): KeySource {
  let cached: { keys: Jwk[]; until: number } | null = null;
  return async () => {
    if (cached && cached.until > nowMs()) return cached.keys;
    const res = await fetchFn(GOOGLE_CERTS_URL);
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error('google_certs_http');
    }
    const body = (await res.json()) as { keys?: Jwk[] };
    cached = { keys: body.keys ?? [], until: nowMs() + 3_600_000 };
    return cached.keys;
  };
}

export type PushCheck = { audience: string; serviceAccount: string };

/** Whether `authorization` is a valid Google OIDC token for our push subscription. */
export async function verifyPushToken(
  authorization: string | null,
  check: PushCheck,
  keys: KeySource,
  nowMs: number,
): Promise<Result<true, 'forged'>> {
  const match = /^Bearer\s+([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(authorization ?? '');
  if (!match) return err('forged');
  const [, h, p, s] = match as unknown as [string, string, string, string];
  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(h))) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return err('forged');
    const jwk = (await keys()).find((k) => k.kid === header.kid);
    if (!jwk) return err('forged');
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      base64UrlDecode(s),
      enc.encode(`${h}.${p}`),
    );
    if (!valid) return err('forged');
    const claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(p))) as Record<string, unknown>;
    const now = nowMs / 1000;
    const issuerOk = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    const timeOk =
      typeof claims.exp === 'number' && claims.exp > now - 60 &&
      (typeof claims.iat !== 'number' || claims.iat < now + 300);
    if (
      !issuerOk || !timeOk || claims.aud !== check.audience ||
      claims.email !== check.serviceAccount || claims.email_verified !== true
    ) {
      return err('forged');
    }
    return ok(true);
  } catch {
    return err('forged');
  }
}
