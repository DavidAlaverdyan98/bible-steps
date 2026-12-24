import { localDate } from '@/domain/time.ts';

import { fakeSupportInfo } from './fakeSupportSource';

const day = localDate('2027-01-13');

describe('fake support data (D92)', () => {
  test('D92: not a supporter has no plan and no lamps', () => {
    const info = fakeSupportInfo('none', day, false);
    expect(info.status).toBe('none');
    expect(info.plan).toBeNull();
    expect(info.collected).toEqual([]);
  });

  test('D92: a supporter has a plan, lamps and a next lamp date', () => {
    const info = fakeSupportInfo('active', day, false);
    expect(info.plan).toEqual({ amount: 3, currency: 'USD', store: 'google' });
    expect(info.collected.length).toBeGreaterThan(0);
    expect(info.nextLampOn).toBe('2027-01-25');
    expect(info.endsOn).toBeNull();
  });

  test('D92: cancelled in the paid period shows the end date instead of a next lamp', () => {
    const info = fakeSupportInfo('cancelled', day, true);
    expect(info.status).toBe('cancelled');
    expect(info.nextLampOn).toBeNull();
    expect(info.endsOn).toBe('2027-01-25');
    expect(info.badgeVisible).toBe(true);
  });

  test('D92: support ended keeps the collected lamps, nothing else', () => {
    const info = fakeSupportInfo('ended', day, true);
    expect(info.collected.length).toBeGreaterThan(0);
    expect(info.plan).toBeNull();
    expect(info.nextLampOn).toBeNull();
    expect(info.endsOn).toBeNull();
    expect(info.badgeVisible).toBe(false);
  });
});
