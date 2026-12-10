import type { ReminderNote, ReminderPort } from './reminderSync';

/** A phone's notification list in memory, for tests. */
export function fakeReminderPort(
  options: { permitted?: boolean; fail?: boolean; others?: string[] } = {},
) {
  const scheduled = new Map<string, ReminderNote | null>(
    (options.others ?? []).map((id) => [id, null]),
  );
  const state = { permitted: options.permitted ?? true, fail: options.fail ?? false };
  const port: ReminderPort = {
    permitted: () => Promise.resolve(state.permitted),
    scheduledIds: () =>
      state.fail ? Promise.reject(new Error('native')) : Promise.resolve([...scheduled.keys()]),
    cancel: (id) => {
      scheduled.delete(id);
      return Promise.resolve();
    },
    schedule: (note) => {
      scheduled.set(note.id, note);
      return Promise.resolve();
    },
  };
  const notes = () =>
    [...scheduled.values()]
      .filter((n): n is ReminderNote => n !== null)
      .sort((a, b) => a.at.getTime() - b.at.getTime());
  return { port, state, scheduled, notes };
}
