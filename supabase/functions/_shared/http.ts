import type { z } from './deps.ts';

/* JSON replies and errors for the Edge Functions. Errors are `{ error: { code, message } }` with the
   right HTTP status, never SQL or stack traces (docs/architecture.md, "Edge Functions"). */

export const MAX_BODY_BYTES = 256 * 1024;

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function errorResponse(status: number, code: string, message: string): Response {
  return json(status, { error: { code, message } });
}

export type BodyResult = { ok: true; value: unknown } | { ok: false; response: Response };

/** The request's JSON body, refusing anything over 256 KB before and after reading it. */
export async function readJsonBody(req: Request): Promise<BodyResult> {
  const tooLarge = {
    ok: false as const,
    response: errorResponse(413, 'body_too_large', 'The request is larger than 256 KB.'),
  };
  const declared = Number(req.headers.get('Content-Length') ?? '0');
  if (declared > MAX_BODY_BYTES) return tooLarge;

  // Read in chunks and stop as soon as the limit is passed, even without a Content-Length.
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    const reader = req.body?.getReader();
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return tooLarge;
      }
      chunks.push(value);
    }
  } catch {
    return {
      ok: false,
      response: errorResponse(400, 'invalid_body', 'The body could not be read.'),
    };
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) as unknown };
  } catch {
    return {
      ok: false,
      response: errorResponse(400, 'invalid_json', 'The body is not valid JSON.'),
    };
  }
}

/** A key name short and plain enough to repeat back; anything else is reported as its parent. */
const FIELD_NAME = /^[A-Za-z0-9_]{1,40}$/;

/** Where an issue is: a strict object names each unknown key, so a server older than the app shows. */
function issuePaths(issue: z.core.$ZodIssue): string[] {
  const at = issue.path.map(String);
  if (issue.code === 'unrecognized_keys') {
    return issue.keys.map((key) => (FIELD_NAME.test(key) ? [...at, key] : at).join('.'));
  }
  return [at.join('.')];
}

/** The 400 reply for a body the schema refused: field paths only, never what the phone sent. */
export function invalidRequest(error: z.ZodError): Response {
  const named = [...new Set(error.issues.flatMap(issuePaths).filter((p) => p !== ''))];
  // "(body)" (an empty body, not an object, a whole-body check) only when nothing is more precise.
  const fields = named.length > 0 ? named : ['(body)'];
  return errorResponse(400, 'invalid_request', `Invalid fields: ${fields.slice(0, 5).join(', ')}`);
}
