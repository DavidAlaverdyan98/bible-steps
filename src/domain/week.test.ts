import { localDate as d } from './time.ts';
import { weekLamps, weekOf } from './week.ts';

describe('weekOf', () => {
  it('D87: the week starts on Monday in both languages', () => {
    // 2026-12-19 is a Saturday.
    expect(weekOf(d('2026-12-19'))).toEqual(
      ['14', '15', '16', '17', '18', '19', '20'].map((n) => d(`2026-12-${n}`)),
    );
  });

  it('D87: a Monday and a Sunday stay in their own week', () => {
    expect(weekOf(d('2026-12-14'))[0]).toBe(d('2026-12-14'));
    expect(weekOf(d('2026-12-20'))[0]).toBe(d('2026-12-14'));
    expect(weekOf(d('2026-12-21'))[0]).toBe(d('2026-12-21'));
  });

  it('D87: a week across the new year', () => {
    expect(weekOf(d('2027-01-01'))).toEqual([
      d('2026-12-28'),
      d('2026-12-29'),
      d('2026-12-30'),
      d('2026-12-31'),
      d('2027-01-01'),
      d('2027-01-02'),
      d('2027-01-03'),
    ]);
  });
});

describe('weekLamps', () => {
  it('R10, D71, D87: a lamp is lit on each day with a finished lesson or Practice', () => {
    const studied = new Set(['2026-12-14', '2026-12-16', '2026-12-19']);
    const lamps = weekLamps(d('2026-12-19'), (x) => studied.has(x));
    expect(lamps.map((l) => [l.date, l.state])).toEqual([
      ['2026-12-14', 'lit'],
      ['2026-12-15', 'unlit'],
      ['2026-12-16', 'lit'],
      ['2026-12-17', 'unlit'],
      ['2026-12-18', 'unlit'],
      ['2026-12-19', 'lit'],
      ['2026-12-20', 'ahead'],
    ]);
  });

  it('D87: today stays "today" (a dashed lamp) until something is finished', () => {
    const lamps = weekLamps(d('2026-12-16'), () => false);
    expect(lamps.filter((l) => l.isToday).map((l) => l.date)).toEqual(['2026-12-16']);
    expect(lamps.map((l) => l.state)).toEqual([
      'unlit',
      'unlit',
      'today',
      'ahead',
      'ahead',
      'ahead',
      'ahead',
    ]);
  });
});
