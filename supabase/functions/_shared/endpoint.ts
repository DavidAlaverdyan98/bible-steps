import type { Authenticate } from './auth.ts';
import type { Sql, TransactionSql, z } from './deps.ts';
import { errorResponse, json, readJsonBody } from './http.ts';
import { afterReply, type Deliver, type PushOut } from './push.ts';

/* The shape every authenticated JSON function shares: POST only, a verified user, a body checked
   by a strict schema, one transaction, errors without SQL or user data (docs/architecture.md). */

/** `deliver` sends the push notifications a run collected, after its transaction commits (D79). */
export type Deps = { now: () => Date; authenticate: Authenticate; sql: Sql; deliver?: Deliver };

export type Outcome<T> =
  | { ok: true; body: T; pushes?: PushOut[] }
  | { ok: false; status: number; code: string; message: string };

export async function handleAuthenticated<I, O>(
  req: Request,
  deps: Deps,
  schema: z.ZodType<I>,
  run: (tx: TransactionSql, userId: string, input: I, now: string) => Promise<Outcome<O>>,
): Promise<Response> {
  if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
  const userId = await deps.authenticate(req);
  if (userId === null) return errorResponse(401, 'unauthorized', 'Sign in again.');
  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.value);
  if (!parsed.success) {
    // Field paths only: never echo what the phone sent.
    const fields = [...new Set(parsed.error.issues.map((i) => i.path.join('.') || '(body)'))];
    return errorResponse(
      400,
      'invalid_request',
      `Invalid fields: ${fields.slice(0, 5).join(', ')}`,
    );
  }
  const input = parsed.data;
  const now = deps.now().toISOString();
  let outcome: Outcome<O>;
  try {
    outcome = await deps.sql.begin((tx) => run(tx, userId, input, now));
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    console.error('function failed', typeof code === 'string' ? code : 'unknown');
    return errorResponse(500, 'internal', 'Something went wrong. Try again later.');
  }
  if (outcome.ok && outcome.pushes && outcome.pushes.length > 0 && deps.deliver) {
    await afterReply(deps.deliver(outcome.pushes));
  }
  return outcome.ok
    ? json(200, outcome.body)
    : errorResponse(outcome.status, outcome.code, outcome.message);
}
