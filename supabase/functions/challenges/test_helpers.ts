import type { ChallengeSummary } from '../_shared/challenges.ts';
import { handleAuthenticated } from '../_shared/endpoint.ts';
import { deps, newUser, NOW, request, sql } from '../_shared/test_support.ts';
import { runChallenges } from './run.ts';
import { ChallengesSchema } from './schema.ts';

/* Helpers for the challenges tests (D55): people, friendships, and the function's actions. */

export const call = (token: string | null, payload: unknown, now: string = NOW) =>
  handleAuthenticated(request(token, payload), deps(now), ChallengesSchema, runChallenges);
export const plusHours = (iso: string, h: number) =>
  new Date(Date.parse(iso) + h * 3_600_000).toISOString();

export type User = { id: string; token: string };

export async function person(name: string): Promise<User> {
  const u = await newUser();
  await sql`update public.profiles set username = ${`${name}_${u.id.slice(0, 6)}`},
             avatar_id = 'sunrise' where user_id = ${u.id}`;
  return u;
}

export async function befriend(a: User, b: User): Promise<void> {
  const [x, y] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
  await sql`insert into public.friendships (user_a, user_b, status, requested_by, responded_at)
            values (${x}, ${y}, 'accepted', ${a.id}, now())`;
}

export async function okBody<T>(res: Response): Promise<T> {
  if (res.status !== 200) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as T;
}

export async function create(
  creator: User,
  friends: User[],
  now = NOW,
  target = 10,
): Promise<ChallengeSummary> {
  const res = await call(
    creator.token,
    { action: 'create', target, friendIds: friends.map((f) => f.id) },
    now,
  );
  return (await okBody<{ challenge: ChallengeSummary }>(res)).challenge;
}

export async function list(u: User, now = NOW): Promise<ChallengeSummary[]> {
  return (
    await okBody<{ challenges: ChallengeSummary[] }>(await call(u.token, { action: 'list' }, now))
  ).challenges;
}

export async function join(u: User, id: string, now = NOW): Promise<ChallengeSummary> {
  const res = await call(u.token, { action: 'join', challengeId: id }, now);
  return (await okBody<{ challenge: ChallengeSummary }>(res)).challenge;
}
