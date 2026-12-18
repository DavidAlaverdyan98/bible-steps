import * as fc from 'fast-check';

import offensive from './data/offensive.json';
import reserved from './data/reserved.json';
import { checkUsername } from './username.ts';
import { numberedUsername, suggestUsername } from './usernameSuggestion.ts';

const lists = { offensive, reserved };
const zero = () => 0;

it.each([
  ['...An..Na_9+!....@example.org', 'An.Na_9'],
  ['abcdefghijklmnopqrs.xyz@example.org', 'abcdefghijklmnopqrs'],
  ['Me@example.org', 'Me100'],
  ['x@example.org', 'x100'],
  ['....@example.org', 'learner100'],
  ['admin@example.org', 'learner100'],
  ['bozi_txa@example.org', 'learner100'],
  [null, ''],
  ['broken', ''],
] as const)('D19, R37: cleans only the local part (case %#)', (email, expected) => {
  expect(suggestUsername(email, lists, zero)).toBe(expected);
});

it('R37: a taken name leaves space for digits, even if the first number matches', () => {
  expect(numberedUsername('abcdefghijklmnopq100', lists, zero)).toBe('abcdefghijklmnopq101');
  expect(numberedUsername('abcdefghijklmnop.qrs', lists, zero)).toBe('abcdefghijklmnop100');
});

it('D74, R37: every suggestion passes the same filters as Save', () => {
  fc.assert(
    fc.property(fc.string(), fc.integer({ min: 0, max: 899 }), (part, seed) => {
      const random = () => seed / 900;
      const name = suggestUsername(part + '@example.org', lists, random);
      const alternative = numberedUsername(name, lists, random);
      expect(checkUsername(name, lists).ok).toBe(true);
      expect(checkUsername(alternative, lists).ok).toBe(true);
      expect(alternative).not.toBe(name);
    }),
  );
});
