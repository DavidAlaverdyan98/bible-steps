import { handleAuthenticated } from '../_shared/endpoint.ts';
import { deps, NOW, request, sql } from '../_shared/test_support.ts';
import { runFriends } from './run.ts';
import { FriendsSchema } from './schema.ts';

export const opts = { sanitizeOps: false, sanitizeResources: false };

export const call = (token: string | null, payload: unknown, now: string = NOW) =>
  handleAuthenticated(request(token, payload), deps(now), FriendsSchema, runFriends);

export const plusMinutes = (iso: string, mins: number) =>
  new Date(Date.parse(iso) + mins * 60_000).toISOString();
export const plusHours = (iso: string, hours: number) => plusMinutes(iso, hours * 60);
export const plusDays = (iso: string, days: number) => plusHours(iso, days * 24);

export async function setProfile(userId: string, username: string, avatarId = 'sunrise') {
  await sql`update public.profiles set username = ${username}, avatar_id = ${avatarId}
             where user_id = ${userId}`;
}

export async function errCode(res: Response): Promise<[number, string]> {
  const data = (await res.json()) as { error: { code: string } };
  return [res.status, data.error.code];
}
