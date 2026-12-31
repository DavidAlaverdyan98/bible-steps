import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { after, before, test } from 'node:test';

import { startFakeOAuth, type FakeOAuth } from './auth-local/fakeOAuth.ts';
import { API_URL, clearMail, lastCode, oauthSignIn, phone, sql } from './auth-local/helpers.ts';

// Run by npm run auth:test (scripts/auth-test.ts) — D105: real sign-ins against the local Supabase (Docker, `npx supabase
// start`): email codes, Facebook through a fake login server, account linking, the unconfirmed-
// email attack, names removed, code expiry, password change and account deletion. Never against a
// cloud project: every address it uses is on the local stack only.

let key = '';
let fake: FakeOAuth;
const run = Date.now().toString(36);
let n = 0;
const address = (label: string) => `${label}-${run}-${++n}@example.com`;
const fbId = (label: string) => `fb-${label}-${run}-${++n}`;
const q = (s: string) => s.replace(/'/g, "''");

before(async () => {
  const status = JSON.parse(execSync('npx supabase status -o json', { encoding: 'utf8' })) as {
    API_URL?: string;
    PUBLISHABLE_KEY?: string;
  };
  if (status.API_URL !== API_URL || !status.PUBLISHABLE_KEY) {
    throw new Error('The local Supabase is not running. Start Docker, then: npx supabase start');
  }
  key = status.PUBLISHABLE_KEY;
  fake = await startFakeOAuth();
});

after(async () => {
  await fake.close();
});

/**
 * Signs up with email and confirms with the code from the local mail server, then saves the typed
 * password, as the app does (src/features/account/emailFlow.ts: confirming clears the old one).
 */
async function confirmedEmailUser(email: string, password: string, lang = 'en') {
  const client = phone(key);
  const up = await client.auth.signUp({ email, password, options: { data: { lang } } });
  assert.equal(up.error, null);
  const mail = await lastCode(email);
  assert.ok(mail, 'a code email arrived');
  const verified = await client.auth.verifyOtp({ email, token: mail.code, type: 'signup' });
  assert.equal(verified.error, null);
  assert.ok(verified.data.user);
  assert.equal((await client.auth.updateUser({ password })).error, null);
  return { client, userId: verified.data.user.id };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('D105: an unconfirmed email never opens an account (the owner then signs in with Facebook)', async () => {
  const victim = address('victim');
  const attacker = phone(key);
  const up = await attacker.auth.signUp({ email: victim, password: 'attacker-pass-1' });
  assert.equal(up.error, null);
  assert.equal(up.data.session, null, 'no session before the code');
  const early = await phone(key).auth.signInWithPassword({
    email: victim,
    password: 'attacker-pass-1',
  });
  assert.equal(early.data.session, null, 'the password alone opens nothing before confirmation');
  const owner = await oauthSignIn(phone(key), fake, 'facebook', {
    id: fbId('victim'),
    email: victim,
    name: 'Owner Person',
  });
  assert.equal(owner.error, null);
  const later = await phone(key).auth.signInWithPassword({
    email: victim,
    password: 'attacker-pass-1',
  });
  assert.equal(later.data.session, null, "the attacker's password no longer works");
  assert.equal(later.error?.code, 'invalid_credentials');
});

test('D105: an unconfirmed email never opens an account (the owner then signs up with email)', async () => {
  const victim = address('victim2');
  await phone(key).auth.signUp({ email: victim, password: 'attacker-pass-1' });
  await clearMail();
  await sleep(61_000); // Supabase sends one email a minute per address (max frequency 60 s).
  const owner = await confirmedEmailUser(victim, 'owner-pass-123');
  assert.ok(owner.userId);
  const attacker = await phone(key).auth.signInWithPassword({
    email: victim,
    password: 'attacker-pass-1',
  });
  assert.equal(attacker.data.session, null, "the attacker's password no longer works");
  assert.equal(attacker.error?.code, 'invalid_credentials');
  const ownerAgain = await phone(key).auth.signInWithPassword({
    email: victim,
    password: 'owner-pass-123',
  });
  assert.equal(ownerAgain.data.user?.id, owner.userId);
});

test('D105: confirming clears the password even when the app never saves one (the attacker gains nothing)', async () => {
  const victim = address('victim3');
  await phone(key).auth.signUp({ email: victim, password: 'attacker-pass-1' });
  const mail = await lastCode(victim);
  assert.ok(mail);
  // The owner enters the code from their inbox; the app is killed before it saves a password.
  const owner = phone(key);
  assert.equal(
    (await owner.auth.verifyOtp({ email: victim, token: mail.code, type: 'signup' })).error,
    null,
  );
  const attacker = await phone(key).auth.signInWithPassword({
    email: victim,
    password: 'attacker-pass-1',
  });
  assert.equal(attacker.data.session, null);
  assert.equal(
    sql(`select encrypted_password is null from auth.users where email = '${q(victim)}'`),
    't',
  );
});

test('D105: an unconfirmed email never opens an account (the owner then uses Forgot password)', async () => {
  const victim = address('victim4');
  await phone(key).auth.signUp({ email: victim, password: 'attacker-pass-1' });
  await clearMail();
  await sleep(61_000);
  const owner = phone(key);
  assert.equal((await owner.auth.resetPasswordForEmail(victim)).error, null);
  const mail = await lastCode(victim);
  assert.ok(mail);
  assert.equal(
    (await owner.auth.verifyOtp({ email: victim, token: mail.code, type: 'recovery' })).error,
    null,
  );
  assert.equal((await owner.auth.updateUser({ password: 'owner-pass-123' })).error, null);
  const attacker = await phone(key).auth.signInWithPassword({
    email: victim,
    password: 'attacker-pass-1',
  });
  assert.equal(attacker.data.session, null);
  const again = await phone(key).auth.signInWithPassword({
    email: victim,
    password: 'owner-pass-123',
  });
  assert.equal(again.error, null);
});

test('D105: the same confirmed email opens the same account (email, then Facebook)', async () => {
  const email = address('both');
  const first = await confirmedEmailUser(email, 'good-pass-123');
  const fb = await oauthSignIn(phone(key), fake, 'facebook', {
    id: fbId('both'),
    email,
    name: 'B B',
  });
  assert.equal(fb.userId, first.userId);
});

test('D105: after Facebook, sign-up with that email answers as for a new one and sends nothing; Forgot password adds a password', async () => {
  const email = address('fbfirst');
  const fb = await oauthSignIn(phone(key), fake, 'facebook', {
    id: fbId('fbfirst'),
    email,
    name: 'C C',
  });
  assert.ok(fb.userId);
  await clearMail();
  const fresh = await phone(key).auth.signUp({ email: address('new'), password: 'good-pass-123' });
  const again = await phone(key).auth.signUp({ email, password: 'other-pass-123' });
  assert.equal(again.error, null, 'no "already registered"');
  assert.equal(again.data.session, null);
  assert.equal(fresh.data.session, null);
  assert.equal(await lastCode(email), null, 'no email to the existing address');
  const client = phone(key);
  assert.equal((await client.auth.resetPasswordForEmail(email)).error, null);
  const mail = await lastCode(email);
  assert.ok(mail);
  assert.equal(
    (await client.auth.verifyOtp({ email, token: mail.code, type: 'recovery' })).error,
    null,
  );
  assert.equal((await client.auth.updateUser({ password: 'added-pass-123' })).error, null);
  const signedIn = await phone(key).auth.signInWithPassword({ email, password: 'added-pass-123' });
  assert.equal(signedIn.data.user?.id, fb.userId, 'the same account');
});

test('D105: an account made with Google gets a password with Forgot password (same account)', async () => {
  // Supabase can't run a fake Google sign-in, so the Google account is written as its sign-in
  // writes it: a confirmed user with only a Google identity.
  const email = address('google');
  const id = sql(`
    with u as (
      insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, recovery_token, email_change_token_new,
                              email_change, email_change_token_current, reauthentication_token,
                              phone_change, phone_change_token)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated',
              'authenticated', '${q(email)}', now(),
              '{"provider":"google","providers":["google"]}',
              '{"name":"Ani Google","full_name":"Ani Google","avatar_url":"https://x.invalid/p.png"}',
              now(), now(), '', '', '', '', '', '', '', '')
      returning id)
    insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    select 'g-${run}', id, jsonb_build_object('sub', 'g-${run}', 'email', '${q(email)}',
           'email_verified', true, 'name', 'Ani Google', 'picture', 'https://x.invalid/p.png'),
           'google', now(), now() from u
    returning user_id;`).split('\n')[0];
  assert.ok(id);
  assert.equal(
    sql(
      `select identity_data ? 'name' or identity_data ? 'picture' from auth.identities where provider_id = 'g-${run}'`,
    ),
    'f',
    "R26: Google's name and picture are removed",
  );
  assert.equal(
    sql(
      `select raw_user_meta_data ?| array['name', 'full_name', 'avatar_url'] from auth.users where id = '${id}'`,
    ),
    'f',
  );
  const client = phone(key);
  await client.auth.resetPasswordForEmail(email);
  const mail = await lastCode(email);
  assert.ok(mail);
  assert.equal(
    (await client.auth.verifyOtp({ email, token: mail.code, type: 'recovery' })).error,
    null,
  );
  assert.equal((await client.auth.updateUser({ password: 'google-pass-123' })).error, null);
  const signedIn = await phone(key).auth.signInWithPassword({ email, password: 'google-pass-123' });
  assert.equal(signedIn.data.user?.id, id);
});

test('D105, R26: no name or picture is kept after a Facebook sign-in, also after the second', async () => {
  const email = address('names');
  const person = { id: fbId('names'), email, name: 'Ani Petrosyan' };
  const first = await oauthSignIn(phone(key), fake, 'facebook', person);
  assert.ok(first.userId);
  const second = await oauthSignIn(phone(key), fake, 'facebook', person);
  assert.equal(second.userId, first.userId);
  const where = `user_id = '${first.userId}'`;
  const NAMES = `array['name', 'full_name', 'first_name', 'last_name', 'nickname', 'slug', 'picture', 'avatar_url']`;
  assert.equal(
    sql(`select raw_user_meta_data ?| ${NAMES} from auth.users where id = '${first.userId}'`),
    'f',
  );
  assert.equal(sql(`select identity_data ?| ${NAMES} from auth.identities where ${where}`), 'f');
  assert.equal(
    sql(`select raw_user_meta_data::text from auth.users where id = '${first.userId}'`).includes(
      'Ani',
    ),
    false,
  );
  assert.equal(
    sql(`select identity_data::text from auth.identities where ${where}`).includes('Ani'),
    false,
  );
  assert.equal(
    sql(`select count(*) from auth.audit_log_entries where payload::text like '%Ani Petrosyan%'`),
    '0',
  );
  assert.equal(sql(`select identity_data ->> 'email' from auth.identities where ${where}`), email);
});

test('D105: Facebook without an email makes no account', async () => {
  const before = sql('select count(*) from auth.users');
  const r = await oauthSignIn(phone(key), fake, 'facebook', {
    id: fbId('noemail'),
    email: null,
    name: 'N',
  });
  assert.equal(r.userId, null);
  assert.match(r.error ?? '', /email/i);
  assert.equal(sql('select count(*) from auth.users'), before);
});

test('D105: sign-in and Forgot password never tell whether an address has an account', async () => {
  const email = address('known');
  await confirmedEmailUser(email, 'good-pass-123');
  const wrong = await phone(key).auth.signInWithPassword({ email, password: 'wrong-pass-123' });
  const unknown = await phone(key).auth.signInWithPassword({
    email: address('unknown'),
    password: 'wrong-pass-123',
  });
  assert.equal(wrong.error?.code, 'invalid_credentials');
  assert.equal(unknown.error?.code, 'invalid_credentials');
  assert.equal((await phone(key).auth.resetPasswordForEmail(address('nobody'))).error, null);
  // "Send a new code" answers the same for a confirmed account and an unknown address.
  const resendKnown = await phone(key).auth.resend({ type: 'signup', email });
  const resendUnknown = await phone(key).auth.resend({ type: 'signup', email: address('nobody2') });
  assert.equal(resendKnown.error, null);
  assert.equal(resendUnknown.error, null);
});

test('D105: a code works for 15 minutes, not longer', async () => {
  const email = address('expiry');
  const client = phone(key);
  await client.auth.signUp({ email, password: 'good-pass-123' });
  const mail = await lastCode(email);
  assert.ok(mail);
  sql(
    `update auth.users set confirmation_sent_at = now() - interval '16 minutes' where email = '${q(email)}'`,
  );
  const late = await client.auth.verifyOtp({ email, token: mail.code, type: 'signup' });
  assert.equal(late.error?.code, 'otp_expired');
  sql(
    `update auth.users set confirmation_sent_at = now() - interval '14 minutes' where email = '${q(email)}'`,
  );
  const inTime = await client.auth.verifyOtp({ email, token: mail.code, type: 'signup' });
  assert.equal(inTime.error, null);
});

test('D105: the code email holds the code in the app language and nothing the person typed', async () => {
  for (const [lang, word] of [
    ['hy', 'կոդը'],
    ['ru', 'код'],
    ['en', 'code'],
  ] as const) {
    const email = address(`mail-${lang}`);
    await phone(key).auth.signUp({
      email,
      password: 'good-pass-123',
      options: { data: { lang, name: 'Typed Name <b>' } },
    });
    const mail = await lastCode(email);
    assert.ok(mail);
    assert.ok(mail.text.includes(word), `${lang} text`);
    assert.equal(mail.text.includes(email), false, 'no email address in the text');
    assert.equal(mail.text.includes('Typed'), false, 'nothing typed');
    assert.equal(
      sql(
        `select raw_user_meta_data ->> 'name' is null from auth.users where email = '${q(email)}'`,
      ),
      't',
    );
  }
  // An account with no language (Facebook): the email has all three.
  const email = address('mail-none');
  await oauthSignIn(phone(key), fake, 'facebook', { id: fbId('none'), email, name: 'X' });
  await phone(key).auth.resetPasswordForEmail(email);
  const mail = await lastCode(email);
  assert.ok(mail);
  for (const word of ['Bible Steps-ի', 'Your code', 'Ваш код']) assert.ok(mail.text.includes(word));
});

test('D105: the email language follows the app language', async () => {
  const email = address('lang');
  const { client } = await confirmedEmailUser(email, 'good-pass-123', 'en');
  assert.equal((await client.auth.updateUser({ data: { lang: 'ru' } })).error, null);
  assert.equal((await client.auth.updateUser({ data: { lang: 'xx', name: 'Nope' } })).error, null);
  assert.equal(
    sql(`select raw_user_meta_data ->> 'lang' from auth.users where email = '${q(email)}'`),
    '',
  );
  await client.auth.updateUser({ data: { lang: 'ru' } });
  await clearMail();
  await phone(key).auth.resetPasswordForEmail(email);
  const mail = await lastCode(email);
  assert.ok(mail?.text.includes('Ваш код'));
});

test('D105: changing the password works when the last sign-in was months ago', async () => {
  const email = address('oldsession');
  const { client } = await confirmedEmailUser(email, 'good-pass-123');
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token ?? '';
  const sessionId = (
    JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as {
      session_id: string;
    }
  ).session_id;
  sql(
    `update auth.sessions set created_at = now() - interval '100 days' where id = '${sessionId}'`,
  );
  const plain = await client.auth.updateUser({ password: 'changed-pass-1' });
  assert.equal(plain.error?.code, 'reauthentication_needed', 'Secure password change is on');
  // What the app does (src/api/emailAuth.ts): sign in with the current password, then change it.
  assert.equal(
    (await client.auth.signInWithPassword({ email, password: 'good-pass-123' })).error,
    null,
  );
  assert.equal((await client.auth.updateUser({ password: 'changed-pass-1' })).error, null);
  const after = await phone(key).auth.signInWithPassword({ email, password: 'changed-pass-1' });
  assert.equal(after.error, null);
});

test('D105: the server refuses a password over 72 bytes', async () => {
  const r = await phone(key).auth.signUp({ email: address('long'), password: 'ա'.repeat(37) });
  assert.ok(r.error, '74 bytes are refused');
});

test('R28, D105: account deletion works for an email account and a Facebook account', async () => {
  const email = address('delete-email');
  const { client } = await confirmedEmailUser(email, 'good-pass-123');
  const fbEmail = address('delete-fb');
  const person = { id: fbId('delete'), email: fbEmail, name: 'D' };
  const fbClient = phone(key);
  const fb = await oauthSignIn(fbClient, fake, 'facebook', person);
  assert.ok(fb.userId);
  for (const c of [client, fbClient]) {
    const { data } = await c.auth.getSession();
    const res = await fetch(`${API_URL}/functions/v1/delete-account`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${data.session?.access_token ?? ''}`,
        apikey: key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirm: 'delete' }),
    });
    assert.equal(res.status, 200);
  }
  assert.equal(
    sql(`select count(*) from auth.users where email in ('${q(email)}', '${q(fbEmail)}')`),
    '0',
  );
  assert.equal(
    sql(`select count(*) from auth.identities where provider_id = '${q(person.id)}'`),
    '0',
  );
  const back = await oauthSignIn(phone(key), fake, 'facebook', person);
  assert.ok(back.userId);
  assert.notEqual(back.userId, fb.userId, 'R28: a deleted account never comes back');
});

test('D105: PKCE keeps a session saved before it, and refreshes it', async () => {
  const email = address('pkce');
  await confirmedEmailUser(email, 'good-pass-123');
  const store = new Map<string, string>();
  const { createClient } = await import('@supabase/supabase-js');
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const options = (flowType: 'implicit' | 'pkce') => ({
    auth: {
      flowType,
      storage,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const old = createClient(API_URL, key, options('implicit'));
  const signedIn = await old.auth.signInWithPassword({ email, password: 'good-pass-123' });
  const now = createClient(API_URL, key, options('pkce'));
  const { data } = await now.auth.getSession();
  assert.equal(data.session?.user.id, signedIn.data.user?.id, 'the saved session is still there');
  const refreshed = await now.auth.refreshSession();
  assert.equal(refreshed.error, null);
});

test('D81, D105: the local Test accounts still sign in with confirmations on', async () => {
  const email = `t-${run}@local.test`;
  const client = phone(key);
  const up = await client.auth.signUp({ email, password: 'local-pass-123' });
  assert.equal(up.error, null);
  const again = await client.auth.signInWithPassword({ email, password: 'local-pass-123' });
  assert.equal(again.error, null);
});
