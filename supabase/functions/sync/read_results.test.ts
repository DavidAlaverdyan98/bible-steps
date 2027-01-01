import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { readResults } from './read_results.ts';
import { result } from '../_shared/test_support.ts';

/* D101: each result is read on its own. Pure: no database needed. */

Deno.test('D101: an unreadable result is held back alone; the others are read', () => {
  const bad = { ...result(1, { minutesAgo: 30 }), lessonId: null };
  const other = { ...result(2, { minutesAgo: 20 }), courseId: 'other-course' };
  const out = readResults([bad, other]);
  assertEquals(out?.unreadable, [bad.clientResultId]);
  assertEquals(out?.fields, ['lessonId']);
  assertEquals(out?.deferred, []);
  assertEquals(
    out?.results.map((r) => r.clientResultId),
    [other.clientResultId],
  );
});

Deno.test(
  'D101: later lessons of the same course are deferred; earlier ones, other courses and the redo are not',
  () => {
    const bad = { ...result(2, { minutesAgo: 30 }), exerciseCount: -1 };
    const earlier = result(1, { minutesAgo: 40 });
    const later = result(3, { minutesAgo: 20 });
    const redo = result(2, { minutesAgo: 10 });
    const other = { ...result(4, { minutesAgo: 15 }), courseId: 'other-course' };
    const out = readResults([bad, earlier, later, redo, other]);
    assertEquals(out?.unreadable, [bad.clientResultId]);
    assertEquals(out?.deferred, [later.clientResultId]);
    assertEquals(
      out?.results.map((r) => r.clientResultId),
      [earlier.clientResultId, redo.clientResultId, other.clientResultId],
    );
  },
);

Deno.test(
  'D101: a new or bad value in a field the server never judges by gets a safe value',
  () => {
    const out = readResults([
      {
        ...result(1),
        lang: 'fr',
        timeZone: 7,
        localDate: 'next tuesday',
        estMinutes: 999,
        mistakes: -2,
        isRepeat: 'yes',
      },
    ]);
    assertEquals(out?.unreadable, []);
    const [r] = out?.results ?? [];
    assertEquals(
      [r?.lang, r?.timeZone, r?.localDate, r?.estMinutes, r?.mistakes, r?.isRepeat],
      ['en', '', '', 0, 0, false],
    );
  },
);

Deno.test('D101: an unknown field still makes that result unreadable, alone', () => {
  const extra = { ...result(1), admin: true };
  const fine = { ...result(2), courseId: 'other-course' };
  const out = readResults([extra, fine]);
  assertEquals(out?.unreadable, [extra.clientResultId]);
  assertEquals(
    out?.results.map((r) => r.clientResultId),
    [fine.clientResultId],
  );
});

Deno.test('D101: a result whose own ID cannot be read refuses the call', () => {
  assertEquals(readResults([{ ...result(1), clientResultId: 'nope' }]), null);
  assertEquals(readResults(['text']), null);
});
