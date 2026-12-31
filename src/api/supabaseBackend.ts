import {
  createClient,
  FunctionsFetchError,
  FunctionsHttpError,
  isAuthRetryableFetchError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AppState } from 'react-native';
import { z } from 'zod';

import type { SupabaseEnv } from '@/config/env';
import { deviceKeyValue } from '@/data/storage';
import { err, ok, type Result } from '@/lib/result';

import {
  CoursesReplySchema,
  ProfileSchema,
  SyncReplySchema,
  type ApiError,
  type Backend,
  type Profile,
  type User,
} from './backend';
import type { Database } from './database.types';
import { challengesApiOver, type ChallengesApi } from './challengesApi';
import { emailAuthOver, type EmailAuthApi } from './emailAuth';
import { facebookOver, type AuthBrowser, type FacebookApi } from './facebookSignIn';
import { supportApiOver, type SupportApi } from './supportApi';
import { friendsApiOver, type FriendsApi } from './friendsApi';
import { readSessionError } from './sessionErrors';

/** The Supabase client, its session saved in the phone's key-value store (architecture, "auth"). */
function client(config: SupabaseEnv): SupabaseClient<Database> {
  const supabase = createClient<Database>(config.url, config.publishableKey, {
    auth: {
      storage: deviceKeyValue,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      // D105: Facebook comes back with a one-time code only this phone can use. It changes only
      // the browser and email-code flows: Apple and Google ID tokens, refreshes and the saved
      // session work as before, so nobody is signed out.
      flowType: 'pkce',
    },
  });
  // Supabase's advice for React Native: refresh the token only while the app is in front.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
  return supabase;
}

const ProfileRowSchema = z.object({
  daily_goal_minutes: z.number(),
  ui_language: z.string().nullable(),
  username: z.string().nullable().default(null),
  avatar_id: z.string().nullable().default(null),
  challenge_push_muted: z.boolean().default(false),
  username_reset_at: z.string().nullable().default(null),
  consent_learning_data_at: z.string().nullable(),
  terms_version: z.string().nullable(),
  terms_accepted_at: z.string().nullable(),
  age_confirmed_at: z.string().nullable(),
});

const ProfileReplySchema = z.object({ profile: ProfileSchema });

function parse<T>(schema: z.ZodType<T>, value: unknown): Result<T, ApiError> {
  const parsed = schema.safeParse(value);
  return parsed.success ? ok(parsed.data) : err({ kind: 'invalid_reply' });
}

async function functionError(error: unknown): Promise<ApiError> {
  if (error instanceof FunctionsFetchError) return { kind: 'offline' };
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    if (response.status === 401) return { kind: 'unauthorized' };
    let code: string | undefined;
    try {
      const body: unknown = await response.json();
      const parsed = z.object({ error: z.object({ code: z.string() }) }).safeParse(body);
      if (parsed.success) code = parsed.data.error.code;
    } catch {
      // No JSON body.
    }
    return { kind: 'server', status: response.status, ...(code !== undefined && { code }) };
  }
  return { kind: 'server' };
}

/** D105: Facebook opens in the phone's browser and comes back to biblesteps://auth-callback. */
const authBrowser: AuthBrowser = {
  redirectUrl: () => Linking.createURL('auth-callback'),
  async open(url, redirectUrl) {
    const result = await WebBrowser.openAuthSessionAsync(url, redirectUrl);
    return result.type === 'success' ? { type: 'success', url: result.url } : { type: 'cancel' };
  },
};

/** How long a function call may take before it counts as offline. */
const REQUEST_TIMEOUT_MS = 30_000;

/** The read-only lists the Friends screens use (D75, D77). */
type FriendListFunction =
  'get_friends' | 'get_friend_requests' | 'get_blocked_users' | 'get_support_status';

export function supabaseBackend(
  config: SupabaseEnv,
): Backend & {
  friends: FriendsApi;
  challenges: ChallengesApi;
  support: SupportApi;
  emailAuth: EmailAuthApi;
  facebook: FacebookApi;
} {
  const supabase = client(config);

  async function call<T>(name: string, body: Record<string, unknown>, schema: z.ZodType<T>) {
    try {
      const { data, error } = await supabase.functions.invoke<unknown>(name, {
        body,
        // A half-dead connection must not hang a sync forever (it is retried as offline).
        timeout: REQUEST_TIMEOUT_MS,
      });
      if (error) return err(await functionError(error));
      return parse(schema, data);
    } catch {
      return err<ApiError>({ kind: 'offline' });
    }
  }

  async function list<T>(fn: string, row: z.ZodType<T>): Promise<Result<T[], ApiError>> {
    try {
      const { data, error } = await supabase.rpc(fn as FriendListFunction);
      if (error) return err({ kind: error.code ? 'server' : 'offline' });
      return parse(z.array(row), data);
    } catch {
      return err({ kind: 'offline' });
    }
  }

  const toUser = (u: { id: string; email?: string | undefined }): User => ({
    userId: u.id,
    email: u.email ?? null,
  });

  async function currentUser(): Promise<Result<User | null, ApiError>> {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        // An expired token that couldn't be refreshed: only the server saying the session no
        // longer exists counts as gone (D63); offline or a rate limit changes nothing.
        const meaning = readSessionError(error);
        if (meaning === 'offline') return err({ kind: 'offline' });
        if (meaning === 'unknown') return err({ kind: 'server' });
        return ok(null);
      }
      return ok(data.session ? toUser(data.session.user) : null);
    } catch {
      return err({ kind: 'offline' });
    }
  }

  return {
    friends: friendsApiOver(call, list),
    challenges: challengesApiOver(call),
    support: supportApiOver(call, list),
    emailAuth: emailAuthOver(supabase),
    facebook: facebookOver(supabase, authBrowser),
    currentUser,
    async signIn({ provider, token, nonce }) {
      try {
        const { data, error } = await supabase.auth.signInWithIdToken({
          provider,
          token,
          ...(nonce !== undefined && { nonce }),
        });
        if (error || !data.user)
          return err({ kind: 'server', ...(error?.status && { status: error.status }) });
        // D105: a fresh token comes from the database, which keeps no name (R26).
        await supabase.auth.refreshSession().catch(() => undefined);
        return ok(toUser(data.user));
      } catch {
        return err({ kind: 'offline' });
      }
    },
    ...(__DEV__ &&
      config.url.startsWith('http://') && {
        async signInLocalDev(email: string, password: string): Promise<Result<User, ApiError>> {
          try {
            const existing = await supabase.auth.signInWithPassword({ email, password });
            if (!existing.error && existing.data.user) return ok(toUser(existing.data.user));
            if (existing.error && isAuthRetryableFetchError(existing.error)) {
              return err({ kind: 'offline' });
            }
            const created = await supabase.auth.signUp({ email, password });
            if (!created.error && created.data.user && created.data.session) {
              return ok(toUser(created.data.user));
            }
            // D105: the local stack confirms emails, and supabase/seed.sql confirms @local.test
            // addresses at once, so the new account signs in with its password.
            if (!created.error) {
              const again = await supabase.auth.signInWithPassword({ email, password });
              if (!again.error) return ok(toUser(again.data.user));
            }
            if (created.error && isAuthRetryableFetchError(created.error)) {
              return err({ kind: 'offline' });
            }
            const status = created.error?.status ?? existing.error?.status;
            return err({ kind: 'server', ...(status !== undefined && { status }) });
          } catch {
            return err({ kind: 'offline' });
          }
        },
      }),
    async signOut() {
      // Local scope: this phone only; other phones stay signed in.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    },
    async readProfile(): Promise<Result<Profile, ApiError>> {
      const current = await currentUser();
      if (!current.ok) return current;
      const user = current.value;
      if (!user) return err({ kind: 'unauthorized' });
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select(
            'daily_goal_minutes, ui_language, username, avatar_id, challenge_push_muted, username_reset_at, consent_learning_data_at, terms_version, terms_accepted_at, age_confirmed_at',
          )
          .eq('user_id', user.userId)
          .single();
        if (error) return err({ kind: 'server' });
        const row = ProfileRowSchema.safeParse(data);
        if (!row.success) return err({ kind: 'invalid_reply' });
        const r = row.data;
        return parse(ProfileSchema, {
          dailyGoal: r.daily_goal_minutes,
          uiLanguage: r.ui_language,
          username: r.username,
          avatarId: r.avatar_id,
          challengePushMuted: r.challenge_push_muted,
          usernameReset: r.username_reset_at !== null,
          consentLearningDataAt: r.consent_learning_data_at,
          termsVersion: r.terms_version,
          termsAcceptedAt: r.terms_accepted_at,
          ageConfirmedAt: r.age_confirmed_at,
        });
      } catch {
        return err({ kind: 'offline' });
      }
    },
    async updateProfile(update) {
      const reply = await call('update-profile', update, ProfileReplySchema);
      return reply.ok ? ok(reply.value.profile) : reply;
    },
    async enroll(courseId, action) {
      const reply = await call('enrollment', { courseId, action }, CoursesReplySchema);
      return reply.ok ? ok(reply.value.courses) : reply;
    },
    async deleteAccount() {
      const reply = await call(
        'delete-account',
        { confirm: 'delete' },
        z.object({ deleted: z.literal(true) }),
      );
      return reply.ok ? ok(true as const) : reply;
    },
    sync(request) {
      return call('sync', request, SyncReplySchema);
    },
    async refreshSession() {
      try {
        const { data, error } = await supabase.auth.refreshSession();
        if (error) {
          const meaning = readSessionError(error);
          return err({
            kind:
              meaning === 'gone' ? 'unauthorized' : meaning === 'offline' ? 'offline' : 'server',
          });
        }
        return data.session ? ok(true as const) : err({ kind: 'unauthorized' });
      } catch {
        return err({ kind: 'offline' });
      }
    },
  };
}
