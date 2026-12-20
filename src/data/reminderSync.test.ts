import { localDate } from '@/domain/time.ts';

import {
  createReminderScheduler,
  REMINDER_PREFIX,
  rescheduleReminders,
  type ReminderInput,
} from './reminderSync';
import { fakeReminderPort } from './testingReminders';

const input = (overrides: Partial<ReminderInput> = {}): ReminderInput => ({
  now: new Date('2027-01-11T10:00:00Z'), // 14:00 in Yerevan
  timeZone: 'Asia/Yerevan',
  settings: { enabled: true, time: '19:00' },
  studiedToday: false,
  sound: true,
  text: (date) => ({ title: 'Bible Steps', body: `line for ${date}` }),
  ...overrides,
});

describe('rescheduleReminders', () => {
  it('R21: goal unmet: exactly one reminder today, at the set time, and one a day after', async () => {
    const fake = fakeReminderPort();
    expect(await rescheduleReminders(fake.port, input())).toEqual({ ok: true, value: 7 });
    const notes = fake.notes();
    expect(notes[0]).toEqual({
      id: `${REMINDER_PREFIX}2027-01-11`,
      at: new Date('2027-01-11T15:00:00Z'),
      title: 'Bible Steps',
      sound: true,
      body: 'line for 2027-01-11',
    });
    expect(notes.filter((n) => n.id.endsWith('2027-01-11'))).toHaveLength(1);
  });

  it("R21, D71: a lesson finished today: today's reminder is cancelled, the next days stay", async () => {
    const fake = fakeReminderPort();
    await rescheduleReminders(fake.port, input());
    await rescheduleReminders(fake.port, input({ studiedToday: true }));
    const ids = fake.notes().map((n) => n.id);
    expect(ids).not.toContain(`${REMINDER_PREFIX}2027-01-11`);
    expect(ids[0]).toBe(`${REMINDER_PREFIX}2027-01-12`);
    expect(ids).toHaveLength(7);
  });

  it('R21: turned off, none are left; other notifications are never touched', async () => {
    const fake = fakeReminderPort({ others: ['challenge-1'] });
    await rescheduleReminders(fake.port, input());
    const off = input({ settings: { enabled: false, time: '19:00' } });
    expect(await rescheduleReminders(fake.port, off)).toEqual({ ok: true, value: 0 });
    expect([...fake.scheduled.keys()]).toEqual(['challenge-1']);
  });

  it('R21: a new time moves every reminder, still one a day', async () => {
    const fake = fakeReminderPort();
    await rescheduleReminders(fake.port, input());
    await rescheduleReminders(fake.port, input({ settings: { enabled: true, time: '07:30' } }));
    const notes = fake.notes();
    expect(notes).toHaveLength(7);
    expect(notes[0]?.at).toEqual(new Date('2027-01-12T03:30:00Z')); // 07:30 tomorrow
  });

  it('R21: without permission nothing is scheduled; a native failure is reported, not thrown', async () => {
    const denied = fakeReminderPort({ permitted: false });
    expect(await rescheduleReminders(denied.port, input())).toEqual({
      ok: false,
      error: 'not-permitted',
    });
    expect(denied.notes()).toEqual([]);
    const broken = fakeReminderPort({ fail: true });
    expect(await rescheduleReminders(broken.port, input())).toEqual({ ok: false, error: 'failed' });
  });
});

describe('createReminderScheduler', () => {
  it('R21: changes during a reschedule run once more after it, with the latest settings', async () => {
    const fake = fakeReminderPort();
    let met = false;
    const done = jest.fn();
    const scheduler = createReminderScheduler(fake.port, () => input({ studiedToday: met }), done);
    const first = scheduler.run();
    met = true;
    void scheduler.run();
    void scheduler.run();
    await first;
    expect(done).toHaveBeenCalledTimes(2);
    expect(fake.notes()[0]?.id).toBe(`${REMINDER_PREFIX}${localDate('2027-01-12')}`);
  });
});
