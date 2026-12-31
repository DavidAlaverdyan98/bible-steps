import { localDate } from './time.ts';
import {
  daysUntil,
  heroLamp,
  isActiveSupporter,
  warnsBeforeDelete,
  ORIGINAL_LAMP,
  showsSupportRow,
  type SupportStatus,
} from './support.ts';

const collected = ['pomegranate', 'apricot'];
const on = { enabled: true, signedIn: true, collected };

describe('support (D92)', () => {
  test('D92: only a plan that will renew gets the warning before deleting the account', () => {
    expect(warnsBeforeDelete('active')).toBe(true);
    expect(warnsBeforeDelete('cancelled')).toBe(false);
    expect(warnsBeforeDelete('ended')).toBe(false);
    expect(warnsBeforeDelete('none')).toBe(false);
  });

  test('D92: active and cancelled-in-paid-period count as supporters; none and ended do not', () => {
    const cases: [SupportStatus, boolean][] = [
      ['none', false],
      ['active', true],
      ['cancelled', true],
      ['ended', false],
    ];
    for (const [status, expected] of cases) expect(isActiveSupporter(status)).toBe(expected);
  });

  test('D92: "Support Bible Steps" shows for non-supporters and after support ended', () => {
    expect(showsSupportRow('none')).toBe(true);
    expect(showsSupportRow('ended')).toBe(true);
    expect(showsSupportRow('active')).toBe(false);
    expect(showsSupportRow('cancelled')).toBe(false);
  });

  test('D92: with the flag off the hero is always the original lamp', () => {
    expect(heroLamp({ ...on, enabled: false, chosen: 'apricot' })).toBe(ORIGINAL_LAMP);
  });

  test('D92: signed out, the hero is the original lamp', () => {
    expect(heroLamp({ ...on, signedIn: false, chosen: 'apricot' })).toBe(ORIGINAL_LAMP);
  });

  test('D92: a chosen lamp the user collected is worn', () => {
    expect(heroLamp({ ...on, chosen: 'apricot' })).toBe('apricot');
  });

  test('D92: a chosen lamp the user has not collected falls back to the original', () => {
    expect(heroLamp({ ...on, chosen: 'sevan' })).toBe(ORIGINAL_LAMP);
    expect(heroLamp({ ...on, chosen: null })).toBe(ORIGINAL_LAMP);
  });

  test('D92: days until the next lamp, never negative', () => {
    expect(daysUntil(localDate('2027-01-25'), localDate('2027-01-13'))).toBe(12);
    expect(daysUntil(localDate('2027-01-13'), localDate('2027-01-13'))).toBe(0);
    expect(daysUntil(localDate('2027-01-10'), localDate('2027-01-13'))).toBe(0);
  });
});
