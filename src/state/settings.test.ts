import { memoryKeyValue } from '@/data/keyValue';
import { localDate as d } from '@/domain/time.ts';

import { createSettingsStore, DEFAULT_SETTINGS, SETTINGS_VERSION } from './settings';
import { hydrated } from './testing';

async function open(kv = memoryKeyValue()) {
  const store = createSettingsStore(kv);
  await hydrated(store);
  return store;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const data = (s: ReturnType<typeof createSettingsStore>) => {
  const {
    uiLanguage,
    dailyGoal,
    goalHistory,
    onboardingDone,
    activeCourses,
    reminders,
    soundEffects,
    signUpAskedAt,
    homeCourseId,
  } = s.getState();
  return {
    uiLanguage,
    dailyGoal,
    goalHistory,
    onboardingDone,
    activeCourses,
    reminders,
    soundEffects,
    signUpAskedAt,
    homeCourseId,
  };
};

describe('settings store', () => {
  it('R1: starts with no language chosen and a 10-minute goal', async () => {
    expect(data(await open())).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.dailyGoal).toBe(10);
  });

  it('R1, D31: choices are still there after a restart', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    const { setUiLanguage, setDailyGoal, addCourse, completeOnboarding } = store.getState();
    setUiLanguage('hy');
    setDailyGoal(15, d('2027-01-11'));
    addCourse('simple-bible', '2027-01-11T08:00:00.000Z');
    completeOnboarding();
    await flush();
    expect(data(await open(kv))).toEqual({
      uiLanguage: 'hy',
      dailyGoal: 15,
      goalHistory: [{ from: '2027-01-11', minutes: 15 }],
      onboardingDone: true,
      activeCourses: [
        { courseId: 'simple-bible', addedAt: '2027-01-11T08:00:00.000Z', active: true },
      ],
      reminders: DEFAULT_SETTINGS.reminders,
      soundEffects: true,
      signUpAskedAt: null,
      homeCourseId: null,
    });
  });

  it('D106: the course Home shows is still there after a restart, and sign-out forgets it', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().setHomeCourse('deeper-bible');
    await flush();
    const again = await open(kv);
    expect(again.getState().homeCourseId).toBe('deeper-bible');
    again.getState().resetAll();
    expect(again.getState().homeCourseId).toBeNull();
  });

  it('D1: changing the goal adds an entry from today; the same day twice keeps the last', async () => {
    const store = await open();
    store.getState().setDailyGoal(5, d('2027-01-11'));
    store.getState().setDailyGoal(20, d('2027-01-14'));
    store.getState().setDailyGoal(15, d('2027-01-14'));
    expect(store.getState().goalHistory).toEqual([
      { from: '2027-01-11', minutes: 5 },
      { from: '2027-01-14', minutes: 15 },
    ]);
    expect(store.getState().dailyGoal).toBe(15);
  });

  it('adding a course twice keeps one entry', async () => {
    const store = await open();
    store.getState().addCourse('simple-bible', '2027-01-11T08:00:00.000Z');
    store.getState().addCourse('simple-bible', '2027-02-01T08:00:00.000Z');
    expect(store.getState().activeCourses).toHaveLength(1);
  });

  it('D31: a version-0 snapshot migrates: its goal becomes the history', async () => {
    const v0 = {
      state: {
        uiLanguage: 'en',
        dailyGoal: 20,
        onboardingDone: true,
        activeCourses: [{ courseId: 'simple-bible', addedAt: '2027-01-11T08:00:00.000Z' }],
      },
      version: 0,
    };
    const kv = memoryKeyValue({ settings: JSON.stringify(v0) });
    const store = await open(kv);
    expect(data(store)).toEqual({
      uiLanguage: 'en',
      dailyGoal: 20,
      goalHistory: [{ from: '2000-01-01', minutes: 20 }],
      onboardingDone: true,
      activeCourses: [
        { courseId: 'simple-bible', addedAt: '2027-01-11T08:00:00.000Z', active: true },
      ],
      reminders: { enabled: false, time: '19:00', asked: false },
      soundEffects: true,
      signUpAskedAt: null,
      homeCourseId: null,
    });
    await flush();
    expect(JSON.parse(kv.snapshot().settings ?? '').version).toBe(SETTINGS_VERSION);
  });

  it('D43: a damaged field goes back to its default; the other fields are kept', async () => {
    const saved = {
      state: {
        uiLanguage: 'hy',
        dailyGoal: 15,
        goalHistory: [{ from: '2027-01-11', minutes: 15 }],
        onboardingDone: true,
        activeCourses: [{ courseId: 'simple-bible', addedAt: 'yesterday', active: true }],
        reminders: { enabled: true, time: '07:30', asked: true },
        soundEffects: false,
      },
      version: SETTINGS_VERSION,
    };
    const store = await open(memoryKeyValue({ settings: JSON.stringify(saved) }));
    // D104, D106: settings saved before them have no signUpAskedAt or homeCourseId.
    expect(data(store)).toEqual({
      ...saved.state,
      activeCourses: [],
      signUpAskedAt: null,
      homeCourseId: null,
    });
  });

  it('D66: version-1 settings get reminders, off and not asked yet; the rest is kept', async () => {
    const {
      reminders: _r,
      soundEffects: _s,
      ...v1
    } = {
      ...DEFAULT_SETTINGS,
      uiLanguage: 'hy' as const,
      onboardingDone: true,
    };
    const kv = memoryKeyValue({ settings: JSON.stringify({ state: v1, version: 1 }) });
    expect(data(await open(kv))).toEqual({
      ...v1,
      reminders: { enabled: false, time: '19:00', asked: false },
      soundEffects: true,
    });
  });

  it('D37, D73: version-2 settings get soundEffects on by default, and changes persist', async () => {
    const { soundEffects: _s, ...v2 } = {
      ...DEFAULT_SETTINGS,
      uiLanguage: 'hy' as const,
      onboardingDone: true,
      reminders: { enabled: true, time: '20:00', asked: true },
    };
    const kv = memoryKeyValue({ settings: JSON.stringify({ state: v2, version: 2 }) });
    const store = await open(kv);
    expect(data(store)).toEqual({ ...v2, soundEffects: true });
    store.getState().setSoundEffects(false);
    await flush();
    expect(data(await open(kv)).soundEffects).toBe(false);
  });

  it('R21, D66: reminders can be turned on or off and their time changed; S17 counts as asked', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().markRemindersAsked();
    expect(store.getState().reminders).toEqual({ enabled: false, time: '19:00', asked: true });
    store.getState().setRemindersEnabled(true);
    store.getState().setReminderTime('07:30');
    await flush();
    expect(data(await open(kv)).reminders).toEqual({ enabled: true, time: '07:30', asked: true });
  });

  it('D43: settings that fail the check give the defaults instead of a crash', async () => {
    const bad = { state: { ...DEFAULT_SETTINGS, dailyGoal: 7 }, version: SETTINGS_VERSION };
    for (const text of [JSON.stringify(bad), 'not json', 'null']) {
      expect(data(await open(memoryKeyValue({ settings: text })))).toEqual(DEFAULT_SETTINGS);
    }
  });
  it('D104: when sign-up was last asked persists, and sign-out forgets it', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().markSignUpAsked('2027-01-11T08:00:00.000Z');
    await flush();
    expect((await open(kv)).getState().signUpAskedAt).toBe('2027-01-11T08:00:00.000Z');
    store.getState().resetAll();
    expect(store.getState().signUpAskedAt).toBeNull();
  });

  it('D59: sign-out clears every setting, also after a restart', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().setUiLanguage('hy');
    store.getState().setDailyGoal(20, d('2027-01-11'));
    store.getState().completeOnboarding();
    store.getState().resetAll();
    await flush();
    expect(data(await open(kv))).toEqual(DEFAULT_SETTINGS);
  });
});
