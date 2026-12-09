import * as fc from 'fast-check';

import {
  addDays,
  compareLocalDate,
  dayNumber,
  diffDays,
  fromDayNumber,
  localDate,
  localDateFor,
  msUntilLocalMidnight,
  parseLocalDate,
} from './time.ts';

const d = localDate;

describe('localDateFor', () => {
  it('D2: a day is the calendar date in the given time zone', () => {
    // 21:30 UTC is already the next day in Yerevan (UTC+4)
    expect(localDateFor('2027-01-11T21:30:00Z', 'Asia/Yerevan')).toBe('2027-01-12');
    expect(localDateFor('2027-01-11T19:59:59Z', 'Asia/Yerevan')).toBe('2027-01-11');
    expect(localDateFor('2027-01-11T20:00:00Z', 'Asia/Yerevan')).toBe('2027-01-12');
  });

  it('D2: Los Angeles across the spring clock change', () => {
    // US clocks go forward on 14 Mar 2027 at 02:00 local (10:00 UTC): UTC-8 before, UTC-7 after.
    expect(localDateFor('2027-03-14T07:59:00Z', 'America/Los_Angeles')).toBe('2027-03-13');
    expect(localDateFor('2027-03-14T08:00:00Z', 'America/Los_Angeles')).toBe('2027-03-14');
    expect(localDateFor('2027-03-15T06:59:00Z', 'America/Los_Angeles')).toBe('2027-03-14');
    expect(localDateFor('2027-03-15T07:00:00Z', 'America/Los_Angeles')).toBe('2027-03-15');
  });

  it('D2: Berlin across the autumn clock change', () => {
    // EU clocks go back on 31 Oct 2027 at 03:00 local (01:00 UTC): UTC+2 before, UTC+1 after.
    expect(localDateFor('2027-10-30T21:59:00Z', 'Europe/Berlin')).toBe('2027-10-30');
    expect(localDateFor('2027-10-30T22:00:00Z', 'Europe/Berlin')).toBe('2027-10-31');
    expect(localDateFor('2027-10-31T22:59:00Z', 'Europe/Berlin')).toBe('2027-10-31');
    expect(localDateFor('2027-10-31T23:00:00Z', 'Europe/Berlin')).toBe('2027-11-01');
  });

  it('D2: Pacific/Kiritimati is UTC+14', () => {
    expect(localDateFor('2027-06-01T09:59:00Z', 'Pacific/Kiritimati')).toBe('2027-06-01');
    expect(localDateFor('2027-06-01T10:00:00Z', 'Pacific/Kiritimati')).toBe('2027-06-02');
  });

  it('D2: the end of a year', () => {
    expect(localDateFor('2027-12-31T20:00:00Z', 'Asia/Yerevan')).toBe('2028-01-01');
    expect(localDateFor('2028-01-01T05:00:00Z', 'America/Los_Angeles')).toBe('2027-12-31');
  });

  it('D2: an unknown zone or a bad instant gives null, not a crash', () => {
    expect(localDateFor('2027-01-11T12:00:00Z', 'Not/AZone')).toBeNull();
    expect(localDateFor('yesterday', 'Asia/Yerevan')).toBeNull();
  });

  it('D2: a leap day', () => {
    expect(localDateFor('2028-02-29T12:00:00Z', 'Asia/Yerevan')).toBe('2028-02-29');
    expect(localDateFor('2028-02-29T20:30:00Z', 'Asia/Yerevan')).toBe('2028-03-01');
  });
});

describe('date arithmetic', () => {
  it('D2: addDays crosses months, years and leap days', () => {
    expect(addDays(d('2027-12-31'), 1)).toBe('2028-01-01');
    expect(addDays(d('2028-02-28'), 1)).toBe('2028-02-29');
    expect(addDays(d('2027-02-28'), 1)).toBe('2027-03-01');
    expect(addDays(d('2027-03-01'), -1)).toBe('2027-02-28');
    expect(addDays(d('2027-03-13'), 2)).toBe('2027-03-15'); // across a clock change: still 2 days
  });

  it('D2: diffDays counts calendar days', () => {
    expect(diffDays(d('2027-12-30'), d('2028-01-02'))).toBe(3);
    expect(diffDays(d('2027-10-31'), d('2027-10-30'))).toBe(-1);
    expect(diffDays(d('2028-02-28'), d('2028-03-01'))).toBe(2);
  });

  it('D2: compareLocalDate orders dates', () => {
    expect(compareLocalDate(d('2027-01-02'), d('2027-01-10'))).toBe(-1);
    expect(compareLocalDate(d('2027-01-10'), d('2027-01-02'))).toBe(1);
    expect(compareLocalDate(d('2027-01-10'), d('2027-01-10'))).toBe(0);
  });

  it('parseLocalDate accepts real dates only', () => {
    expect(parseLocalDate('2028-02-29')).toBe('2028-02-29');
    expect(parseLocalDate('2027-02-29')).toBeNull();
    expect(parseLocalDate('2027-13-01')).toBeNull();
    expect(parseLocalDate('27-1-1')).toBeNull();
    expect(() => localDate('nope')).toThrow('Not a date');
  });

  const dates = fc
    .date({
      min: new Date('1990-01-01T00:00:00Z'),
      max: new Date('2100-12-31T00:00:00Z'),
      noInvalidDate: true,
    })
    .map((x) => d(x.toISOString().slice(0, 10)));

  it('D2: property: addDays(addDays(d, n), -n) = d', () => {
    fc.assert(
      fc.property(dates, fc.integer({ min: -5000, max: 5000 }), (date, n) => {
        expect(addDays(addDays(date, n), -n)).toBe(date);
      }),
    );
  });

  it('D2: property: dayNumber agrees with the calendar (Date.UTC) and fromDayNumber undoes it', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('1900-01-01'), max: new Date('2399-12-31'), noInvalidDate: true }),
        (instant) => {
          const date = localDate(instant.toISOString().slice(0, 10));
          const expected =
            Date.UTC(instant.getUTCFullYear(), instant.getUTCMonth(), instant.getUTCDate()) /
            86_400_000;
          expect(dayNumber(date)).toBe(expected);
          expect(fromDayNumber(dayNumber(date))).toBe(date);
        },
      ),
    );
    expect(dayNumber(localDate('1970-01-01'))).toBe(0);
    expect(dayNumber(localDate('2000-02-29'))).toBe(11_016);
    expect(dayNumber(localDate('2100-03-01')) - dayNumber(localDate('2100-02-28'))).toBe(1);
  });

  it('D2: property: diffDays(d, addDays(d, n)) = n', () => {
    fc.assert(
      fc.property(dates, fc.integer({ min: -5000, max: 5000 }), (date, n) => {
        expect(diffDays(date, addDays(date, n))).toBe(n);
      }),
    );
  });

  it('D2: property: a date and the date in UTC differ by at most one day', () => {
    const zones = [
      'Asia/Yerevan',
      'America/Los_Angeles',
      'Europe/Berlin',
      'Pacific/Kiritimati',
      'Pacific/Pago_Pago',
    ];
    fc.assert(
      fc.property(
        fc.date({
          min: new Date('2000-01-01T00:00:00Z'),
          max: new Date('2090-01-01T00:00:00Z'),
          noInvalidDate: true,
        }),
        fc.constantFrom(...zones),
        (instant, zone) => {
          const utc = d(instant.toISOString().slice(0, 10));
          const local = localDateFor(instant.toISOString(), zone);
          if (!local) throw new Error('no date');
          expect(Math.abs(diffDays(utc, local))).toBeLessThanOrEqual(1);
        },
      ),
    );
  });
});

describe('msUntilLocalMidnight', () => {
  it('D2: the wall-clock time left in the local day', () => {
    // 23:59:00 in Yerevan (UTC+4)
    expect(msUntilLocalMidnight('2027-01-11T19:59:00.000Z', 'Asia/Yerevan')).toBe(60_000);
    // 00:00:00 local: a whole day left
    expect(msUntilLocalMidnight('2027-01-11T20:00:00.000Z', 'Asia/Yerevan')).toBe(86_400_000);
    // 12:00:00.250 in Los Angeles (UTC-8 in January)
    expect(msUntilLocalMidnight('2027-01-11T20:00:00.250Z', 'America/Los_Angeles')).toBe(
      43_199_750,
    );
  });

  it('D2: an Intl engine that leaves out a part gives null, not NaN', () => {
    const spy = jest
      .spyOn(Intl.DateTimeFormat.prototype, 'formatToParts')
      .mockReturnValue([{ type: 'year', value: '2027' }]);
    expect(msUntilLocalMidnight('2027-01-11T12:00:00Z', 'Asia/Yerevan')).toBeNull();
    expect(localDateFor('2027-01-11T12:00:00Z', 'Asia/Yerevan')).toBeNull();
    spy.mockRestore();
  });

  it('D2: an unknown zone or a bad instant gives null', () => {
    expect(msUntilLocalMidnight('2027-01-11T12:00:00Z', 'Not/AZone')).toBeNull();
    expect(msUntilLocalMidnight('soon', 'Asia/Yerevan')).toBeNull();
  });
});
