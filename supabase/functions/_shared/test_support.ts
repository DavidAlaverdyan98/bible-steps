import { supabaseAuthenticator } from './auth.ts';
import { createClient, postgres } from './deps.ts';
import type { SyncDeps } from '../sync/handler.ts';
import type { ResultPayload, SyncResponse } from '../sync/schema.ts';

/* Helpers for the sync tests. They run against the local Supabase (D55); npm run functions:test
   passes its URL and the local stack's standard demo keys. Test users and the test course are
   removed again by `cleanUp`. */

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set: run the tests with npm run functions:test`);
  return value;
}

export const SUPABASE_URL = env('SUPABASE_URL');
export const ANON_KEY = env('SUPABASE_ANON_KEY');
export const SECRET_KEY = env('SUPABASE_SERVICE_ROLE_KEY');

export const sql = postgres(env('SUPABASE_DB_URL'), { max: 4, prepare: false });
const admin = createClient(SUPABASE_URL, SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const authenticate = supabaseAuthenticator(SUPABASE_URL, ANON_KEY);

export const NOW = '2027-01-20T12:00:00.000Z';
export const COURSE = 'fn-test';
export const lessonId = (n: number) => `ft-1-${String(n).padStart(2, '0')}`;
/** Exercise `e` (1–6) of lesson `n`. */
export const exerciseId = (n: number, e: number) => `${lessonId(n)}-e${e}`;
const EXERCISES = [1, 2, 3, 4, 5, 6];

/** Deps with a fixed clock (or a moving one). */
export function deps(now: string | (() => string) = NOW): SyncDeps {
  return { now: () => new Date(typeof now === 'string' ? now : now()), authenticate, sql };
}

/** Twelve lessons of 4 minutes and 6 exercises (with their IDs, D17) in a test course. */
export async function seedCatalog(): Promise<void> {
  for (let n = 1; n <= 12; n++) {
    const ids = EXERCISES.map((e) => exerciseId(n, e));
    await sql`
      insert into public.lessons_catalog
        (lesson_id, course_id, level, position, est_minutes, exercise_count, exercise_ids, version,
         status)
      values (${lessonId(n)}, ${COURSE}, 1, ${n}, 4, 6, ${ids}::text[], 1, 'approved')
      on conflict (lesson_id) do update
        set est_minutes = 4, exercise_count = 6, exercise_ids = excluded.exercise_ids`;
  }
}

const created: string[] = [];

/** A signed-in test user; with `consent` (the default) the profile has accepted the terms (R27). */
export async function newUser({
  consent = true,
  email = `sync-test-${crypto.randomUUID()}@test.local`,
}: { consent?: boolean; email?: string } = {}): Promise<{ id: string; token: string }> {
  const password = crypto.randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  created.push(data.user.id);
  if (consent) {
    await sql`update public.profiles set consent_learning_data_at = now(), terms_version = '2026-12-09',
        terms_accepted_at = now(), age_confirmed_at = now() where user_id = ${data.user.id}`;
  }
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error || !session.data.session) throw new Error('signIn failed');
  return { id: data.user.id, token: session.data.session.access_token };
}

export async function cleanUp(): Promise<void> {
  for (const id of created.splice(0)) await admin.auth.admin.deleteUser(id);
  await sql`delete from public.lessons_catalog where course_id = ${COURSE}`;
  await sql.end();
}

export const minutesBefore = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) - minutes * 60_000).toISOString();

/** A lesson result finished `minutesAgo` before `now`, after `seconds` of work. */
export function result(
  n: number,
  opts: {
    minutesAgo?: number;
    seconds?: number;
    now?: string;
    id?: string;
    wrong?: string[];
  } = {},
): ResultPayload {
  const finishedAt = minutesBefore(opts.now ?? NOW, opts.minutesAgo ?? 10);
  return {
    clientResultId: opts.id ?? crypto.randomUUID(),
    kind: 'lesson',
    courseId: COURSE,
    lessonId: lessonId(n),
    lang: 'en',
    startedAt: new Date(Date.parse(finishedAt) - (opts.seconds ?? 300) * 1000).toISOString(),
    finishedAt,
    timeZone: 'Asia/Yerevan',
    localDate: finishedAt.slice(0, 10),
    estMinutes: 4,
    exerciseCount: 6,
    mistakes: 1,
    wrongExerciseIds: opts.wrong ?? [],
    isRepeat: false,
  };
}

/** A Practice session (R19) with these answers, finished 10 minutes before `now`. */
export function practice(
  answers: { exerciseId: string; correct: boolean }[],
  opts: { now?: string; seconds?: number } = {},
): ResultPayload {
  const finishedAt = minutesBefore(opts.now ?? NOW, 10);
  const wrong = answers.filter((a) => !a.correct).map((a) => a.exerciseId);
  return {
    clientResultId: crypto.randomUUID(),
    kind: 'practice',
    courseId: COURSE,
    lessonId: null,
    lang: 'en',
    startedAt: new Date(Date.parse(finishedAt) - (opts.seconds ?? 120) * 1000).toISOString(),
    finishedAt,
    timeZone: 'Asia/Yerevan',
    localDate: finishedAt.slice(0, 10),
    estMinutes: Math.ceil(answers.length / 3),
    exerciseCount: answers.length,
    mistakes: wrong.length,
    wrongExerciseIds: wrong,
    isRepeat: false,
    practiceAnswers: answers,
  };
}

export function request(token: string | null, body: unknown): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return new Request('http://localhost/functions/v1/sync', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

export const body = (
  results: ResultPayload[],
  timeZone = 'Asia/Yerevan',
  reviewCursor?: number,
) => ({
  timeZone,
  appVersion: '1.0.0',
  results,
  ...(reviewCursor === undefined ? {} : { reviewCursor }),
});

export async function ok(res: Response): Promise<SyncResponse> {
  if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return (await res.json()) as SyncResponse;
}
