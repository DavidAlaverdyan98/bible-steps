import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { handleDeleteAccount } from './handler.ts';

Deno.test('R26: deletion cleanup errors expose no exception data in logs or replies', async () => {
  const marker = 'private-marker';
  const failure = Object.assign(new Error(marker), { code: marker });
  const logs: unknown[][] = [];
  const original = console.error;
  try {
    console.error = (...args) => logs.push(args);
    const res = await handleDeleteAccount(
      new Request('http://localhost/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'delete' }),
      }),
      {
        authenticate: () => Promise.resolve('test'),
        clearChallenges: () => Promise.reject(failure),
        deleteUser: () => Promise.resolve(true),
      },
    );
    assertEquals(res.status, 500);
    assertEquals((await res.text()).includes(marker), false);
    assertEquals(logs, [['delete-account challenge cleanup failed', 'unknown']]);
  } finally {
    console.error = original;
  }
});
