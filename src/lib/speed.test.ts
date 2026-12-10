import { createSpeedMeter, type StartupMarks } from './speed';

function meter(marks: StartupMarks | null = null, start = 1000) {
  let t = start;
  const m = createSpeedMeter(
    () => t,
    () => marks,
  );
  return { m, at: (ms: number) => (t = ms) };
}

describe('speed readout (Task 3.9, D70)', () => {
  it('D70: start time is measured from the app launch when the phone reports it', () => {
    const { m, at } = meter({ startTime: 200, executeJavaScriptBundleEntryPointStart: 700 });
    at(2650.4);
    m.homeShown();
    expect(m.report()).toMatchObject({ startMs: 2450, codeToHomeMs: 1950 });
  });

  it('D70: without startup marks, only code start → Home is known', () => {
    const { m, at } = meter(null, 1000);
    at(1800);
    m.homeShown();
    expect(m.report()).toMatchObject({ startMs: null, codeToHomeMs: 800 });
  });

  it('D70: marks from another clock (nonsense values) are ignored', () => {
    const { m, at } = meter({ startTime: 9e12, executeJavaScriptBundleEntryPointStart: 0 }, 1000);
    at(1500);
    m.homeShown();
    expect(m.report()).toMatchObject({ startMs: null, codeToHomeMs: 500 });
  });

  it('D70: only the first time Home appears counts', () => {
    const { m, at } = meter(null, 0);
    at(900);
    m.homeShown();
    at(5000);
    m.homeShown();
    expect(m.report().codeToHomeMs).toBe(900);
  });

  it('D70: Continue → next exercise keeps the last and the slowest', () => {
    const { m, at } = meter();
    const step = (press: number, shown: number) => {
      at(press);
      m.continuePressed();
      at(shown);
      m.exerciseShown();
    };
    step(2000, 2040);
    step(3000, 3130);
    step(4000, 4060);
    expect(m.report().next).toEqual({ lastMs: 60, slowestMs: 130, count: 3 });
  });

  it('D70: an exercise shown without a Continue (the first one) is not counted', () => {
    const { m, at } = meter();
    at(2000);
    m.exerciseShown();
    m.continuePressed();
    m.cancel();
    at(9000);
    m.exerciseShown();
    expect(m.report().next).toBeNull();
  });

  it('D70: listeners hear every change and can stop listening', () => {
    const { m } = meter();
    const heard = jest.fn();
    const stop = m.subscribe(heard);
    m.homeShown();
    stop();
    m.continuePressed();
    m.exerciseShown();
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
