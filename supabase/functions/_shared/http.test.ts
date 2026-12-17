import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { z } from './deps.ts';
import { invalidRequest } from './http.ts';

/* The 400 reply for a body the schema refuses: field names only, never the values sent. */

async function message(schema: z.ZodType, value: unknown): Promise<string> {
  const parsed = schema.safeParse(value);
  if (parsed.success) throw new Error('expected the schema to refuse the body');
  const res = invalidRequest(parsed.error);
  assertEquals(res.status, 400);
  const { error } = await res.json();
  assertEquals(error.code, 'invalid_request');
  return error.message;
}

// update-profile as deployed before Task 4.1: no username or avatar yet.
const BeforeUsernames = z
  .strictObject({
    dailyGoal: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]).optional(),
    uiLanguage: z.enum(['hy', 'en']).optional(),
    acceptConsent: z.literal(true).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to change.' });

Deno.test(
  'api: unknown fields are named, so an older function on the server is easy to spot',
  async () => {
    // S18 against a project still running the pre-4.1 function answered "Invalid fields: (body)".
    assertEquals(
      await message(BeforeUsernames, { username: 'anna_k', avatarId: 'sunrise' }),
      'Invalid fields: username, avatarId',
    );
  },
);

Deno.test('api: a wrong value is named by its path, never echoed', async () => {
  const msg = await message(BeforeUsernames, { dailyGoal: 7, uiLanguage: 'secret-value' });
  assertEquals(msg, 'Invalid fields: dailyGoal, uiLanguage');
});

Deno.test('api: unknown fields inside a nested object carry their path', async () => {
  const Schema = z.strictObject({ pushToken: z.strictObject({ token: z.string() }) });
  assertEquals(
    await message(Schema, { pushToken: { token: 't', extra: 1 } }),
    'Invalid fields: pushToken.extra',
  );
});

Deno.test('api: an unknown key that is not a plain name is not repeated back', async () => {
  const Schema = z.strictObject({ pushToken: z.strictObject({ token: z.string() }).optional() });
  assertEquals(await message(Schema, { 'anna@example.com': 1 }), 'Invalid fields: (body)');
  assertEquals(
    await message(Schema, { pushToken: { token: 't', 'my prayer': 1 } }),
    'Invalid fields: pushToken',
  );
});

Deno.test('api: an empty or non-object body is still (body)', async () => {
  assertEquals(await message(BeforeUsernames, {}), 'Invalid fields: (body)');
  assertEquals(await message(BeforeUsernames, ['x']), 'Invalid fields: (body)');
});

Deno.test('api: at most five fields are listed', async () => {
  const Schema = z.strictObject({});
  const msg = await message(Schema, { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1 });
  assertEquals(msg, 'Invalid fields: a, b, c, d, e');
});
