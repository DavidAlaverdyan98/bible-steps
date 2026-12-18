import type { Authenticate } from '../_shared/auth.ts';
import { z } from '../_shared/deps.ts';
import { safeErrorCategory } from '../_shared/error_log.ts';
import { errorResponse, json, readJsonBody } from '../_shared/http.ts';

/* POST /functions/v1/delete-account (R28, D58). Deletes the signed-in user; every row of theirs
   goes with it (ON DELETE CASCADE). The body must say so, so a stray call can't delete anything. */

export const DeleteAccountSchema = z.strictObject({ confirm: z.literal('delete') });

/** Deletes the auth user; false if that failed. */
export type DeleteUser = (userId: string) => Promise<boolean>;

export type DeleteDeps = {
  authenticate: Authenticate;
  clearChallenges: (userId: string) => Promise<void>;
  deleteUser: DeleteUser;
};

export async function handleDeleteAccount(req: Request, deps: DeleteDeps): Promise<Response> {
  if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
  const userId = await deps.authenticate(req);
  if (userId === null) return errorResponse(401, 'unauthorized', 'Sign in again.');
  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  if (!DeleteAccountSchema.safeParse(body.value).success) {
    return errorResponse(400, 'invalid_request', 'Send {"confirm":"delete"}.');
  }
  try {
    await deps.clearChallenges(userId);
  } catch (err) {
    console.error('delete-account challenge cleanup failed', safeErrorCategory(err));
    return errorResponse(500, 'internal', 'Something went wrong. Try again later.');
  }
  if (!(await deps.deleteUser(userId))) {
    console.error('delete-account failed');
    return errorResponse(500, 'internal', 'Something went wrong. Try again later.');
  }
  return json(200, { deleted: true });
}
