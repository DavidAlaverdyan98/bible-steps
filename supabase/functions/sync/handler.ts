import type { Authenticate } from '../_shared/auth.ts';
import type { Sql } from '../_shared/deps.ts';
import { errorResponse, json, readJsonBody } from '../_shared/http.ts';
import { afterReply, type Deliver } from '../_shared/push.ts';
import { runSync, type RunOutcome } from './run.ts';
import { MAX_RESULTS, SyncRequestSchema } from './schema.ts';

/* POST /functions/v1/sync (docs/architecture.md, "Sync API"). Time, auth and the database are
   passed in, so tests can inject a clock and a real local database (D55). */

/** `deliver` sends the target-reached notifications after the sync commits (R40, D79). */
export type SyncDeps = { now: () => Date; authenticate: Authenticate; sql: Sql; deliver?: Deliver };

export async function handleSync(req: Request, deps: SyncDeps): Promise<Response> {
  if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');

  const userId = await deps.authenticate(req);
  if (userId === null) return errorResponse(401, 'unauthorized', 'Sign in again.');

  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  const results = (body.value as { results?: unknown } | null)?.results;
  if (Array.isArray(results) && results.length > MAX_RESULTS) {
    return errorResponse(400, 'too_many_results', `Send at most ${MAX_RESULTS} results per call.`);
  }
  const parsed = SyncRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    // Field paths only: never echo what the phone sent.
    const fields = [...new Set(parsed.error.issues.map((i) => i.path.join('.') || '(body)'))];
    return errorResponse(
      400,
      'invalid_request',
      `Invalid fields: ${fields.slice(0, 5).join(', ')}`,
    );
  }

  const now = deps.now().toISOString();
  let outcome: RunOutcome;
  try {
    outcome = await deps.sql.begin((tx) => runSync(tx, userId, parsed.data, now));
  } catch (e) {
    // Only the error's code reaches the log, never SQL values or user data.
    const code = (e as { code?: unknown } | null)?.code;
    console.error('sync failed', typeof code === 'string' ? code : 'unknown');
    return errorResponse(500, 'internal', 'Something went wrong. Try again later.');
  }
  if (outcome.ok && outcome.pushes.length > 0 && deps.deliver) {
    await afterReply(deps.deliver(outcome.pushes));
  }
  return outcome.ok
    ? json(200, outcome.response)
    : errorResponse(outcome.status, outcome.code, outcome.message);
}
