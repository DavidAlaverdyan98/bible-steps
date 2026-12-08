import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { deviceTimeZone, now, setClockForTests, today, useToday } from './clock';

describe('clock', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2027-01-11T19:58:00.000Z') }); // 23:58 in Yerevan
    setClockForTests({ timeZone: () => 'Asia/Yerevan' });
  });
  afterEach(() => {
    setClockForTests(null);
    jest.useRealTimers();
  });

  it('D2: today is the date in the phone time zone', () => {
    expect(now().toISOString()).toBe('2027-01-11T19:58:00.000Z');
    expect(deviceTimeZone()).toBe('Asia/Yerevan');
    expect(today()).toBe('2027-01-11');
    setClockForTests({ timeZone: () => 'America/Los_Angeles' });
    expect(today()).toBe('2027-01-11');
  });

  it('D2: an unknown zone falls back to the UTC date', () => {
    setClockForTests({ timeZone: () => 'Not/AZone', now: () => new Date('2027-01-11T23:30:00Z') });
    expect(today()).toBe('2027-01-11');
  });

  it('D2: useToday changes at local midnight', async () => {
    const { result } = await renderHook(() => useToday());
    expect(result.current).toBe('2027-01-11');
    await act(async () => {
      jest.advanceTimersByTime(60_000); // 23:59
    });
    expect(result.current).toBe('2027-01-11');
    await act(async () => {
      jest.advanceTimersByTime(61_000); // 00:00:01
    });
    expect(result.current).toBe('2027-01-12');
  });

  it('D2: useToday checks again when the app returns to the foreground', async () => {
    let onChange: ((state: AppStateStatus) => void) | undefined;
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      onChange = handler;
      return { remove: jest.fn() };
    });
    const { result } = await renderHook(() => useToday());
    // The phone slept for two days: timers didn't run, but the clock moved on.
    setClockForTests({
      timeZone: () => 'Asia/Yerevan',
      now: () => new Date('2027-01-13T09:00:00Z'),
    });
    await act(async () => onChange?.('active'));
    expect(result.current).toBe('2027-01-13');
    spy.mockRestore();
  });
});
