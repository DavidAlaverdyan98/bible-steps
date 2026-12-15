import * as fc from 'fast-check';

import { REMINDER_DAYS_AHEAD } from './config.ts';
import {
  minuteOfDay,
  reminderLine,
  reminderSchedule,
  reminderTimeOptions,
  shouldOfferReminders,
} from './reminders.ts';
import { localDate, localDateFor, zonedInstant } from './time.ts';

const ON = { enabled: true, time: '19:00' };
const YEREVAN = 'Asia/Yerevan'; // UTC+4, no clock changes
const d = localDate;

describe('reminderSchedule', () => {
  it('R21, D71: with no lesson or Practice yet today, one reminder today at the set time, then one a day for a week', () => {
    const slots = reminderSchedule('2027-01-11T10:00:00Z', YEREVAN, ON, false);
    expect(slots).toHaveLength(REMINDER_DAYS_AHEAD);
    expect(slots[0]).toEqual({ date: '2027-01-11', at: '2027-01-11T15:00:00.000Z' });
    expect(slots[6]).toEqual({ date: '2027-01-17', at: '2027-01-17T15:00:00.000Z' });
  });

  it('R21, D71: once a lesson or Practice is finished today, none today; the week starts tomorrow', () => {
    const slots = reminderSchedule('2027-01-11T10:00:00Z', YEREVAN, ON, true);
    expect(slots.map((s) => s.date)).toEqual([
      '2027-01-12',
      '2027-01-13',
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
      '2027-01-18',
    ]);
  });

  it('R21: past the set time today, the next one is tomorrow', () => {
    const slots = reminderSchedule('2027-01-11T15:00:00Z', YEREVAN, ON, false);
    expect(slots[0]?.date).toBe('2027-01-12');
    expect(slots).toHaveLength(REMINDER_DAYS_AHEAD);
  });

  it('R21: reminders off, a bad time or an unknown zone give none', () => {
    expect(
      reminderSchedule('2027-01-11T10:00:00Z', YEREVAN, { ...ON, enabled: false }, false),
    ).toEqual([]);
    expect(
      reminderSchedule('2027-01-11T10:00:00Z', YEREVAN, { ...ON, time: '25:00' }, false),
    ).toEqual([]);
    expect(reminderSchedule('2027-01-11T10:00:00Z', 'Not/AZone', ON, false)).toEqual([]);
  });

  it('D2: across midnight, "today" is the local date, not the UTC one', () => {
    // 21:30 UTC is 01:30 on Jan 12 in Yerevan: the first reminder is that evening.
    const slots = reminderSchedule('2027-01-11T21:30:00Z', YEREVAN, ON, false);
    expect(slots[0]).toEqual({ date: '2027-01-12', at: '2027-01-12T15:00:00.000Z' });
  });

  it('R21: a reminder just after midnight works on the day it names', () => {
    const slots = reminderSchedule(
      '2027-01-11T10:00:00Z',
      YEREVAN,
      { ...ON, time: '00:30' },
      false,
    );
    expect(slots[0]).toEqual({ date: '2027-01-12', at: '2027-01-11T20:30:00.000Z' });
  });

  it('D66: across a clock change the reminder keeps its wall-clock time', () => {
    // Berlin moves from UTC+1 to UTC+2 on Mar 28, 2027.
    const slots = reminderSchedule('2027-03-26T08:00:00Z', 'Europe/Berlin', ON, false);
    expect(slots.slice(0, 4).map((s) => s.at)).toEqual([
      '2027-03-26T18:00:00.000Z',
      '2027-03-27T18:00:00.000Z',
      '2027-03-28T17:00:00.000Z',
      '2027-03-29T17:00:00.000Z',
    ]);
  });

  it('D66: a time skipped by the clock change comes an hour later; a repeated one, the first time', () => {
    expect(zonedInstant(d('2027-03-28'), 150, 'Europe/Berlin')).toBe('2027-03-28T01:30:00.000Z'); // 03:30 CEST
    expect(zonedInstant(d('2027-10-31'), 150, 'Europe/Berlin')).toBe('2027-10-31T00:30:00.000Z'); // first 02:30
    expect(zonedInstant(d('2027-01-11'), 1140, 'Bad/Zone')).toBeNull();
  });

  it('R21: never more than one a day, never in the past, at the set wall-clock time', () => {
    const zones = [
      'Asia/Yerevan',
      'Europe/Berlin',
      'America/New_York',
      'Australia/Lord_Howe',
      'UTC',
    ];
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2026-01-01'), max: new Date('2030-12-31'), noInvalidDate: true }),
        fc.constantFrom(...zones),
        fc.constantFrom(...reminderTimeOptions()),
        fc.boolean(),
        (now, zone, time, met) => {
          const slots = reminderSchedule(now.toISOString(), zone, { enabled: true, time }, met);
          const dates = slots.map((s) => s.date);
          expect(slots).toHaveLength(REMINDER_DAYS_AHEAD);
          expect(new Set(dates).size).toBe(dates.length);
          for (const s of slots) {
            expect(new Date(s.at).getTime()).toBeGreaterThan(now.getTime());
            expect(localDateFor(s.at, zone)).toBe(s.date);
          }
          if (met) expect(dates).not.toContain(localDateFor(now.toISOString(), zone));
        },
      ),
    );
  });
});

describe('reminder helpers', () => {
  it('D66: the chooser offers every half hour from 06:00 to 22:30, and 19:00 is one of them', () => {
    const options = reminderTimeOptions();
    expect(options[0]).toBe('06:00');
    expect(options.at(-1)).toBe('22:30');
    expect(options).toHaveLength(34);
    expect(options).toContain('19:00');
  });

  it('R21: minuteOfDay reads HH:MM only', () => {
    expect(minuteOfDay('19:00')).toBe(1140);
    expect(minuteOfDay('7:00')).toBeNull();
    expect(minuteOfDay('24:00')).toBeNull();
  });

  it('D66: the reminder line changes from day to day, the same for the same day', () => {
    expect(reminderLine(d('2027-01-11'), 4)).toBe(reminderLine(d('2027-01-11'), 4));
    expect(reminderLine(d('2027-01-12'), 4)).not.toBe(reminderLine(d('2027-01-11'), 4));
    expect(reminderLine(d('2027-01-11'), 0)).toBe(0);
  });

  it('D66: S17 is offered from the second day with a finished lesson, once', () => {
    expect(shouldOfferReminders([d('2027-01-11'), d('2027-01-11')], false)).toBe(false);
    expect(shouldOfferReminders([d('2027-01-11'), d('2027-01-12')], false)).toBe(true);
    expect(shouldOfferReminders([d('2027-01-11'), d('2027-01-14')], false)).toBe(true);
    expect(shouldOfferReminders([d('2027-01-11'), d('2027-01-12')], true)).toBe(false);
  });
});
