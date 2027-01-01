import { renderHook } from '@testing-library/react-native';

import { setClockForTests } from '@/lib/clock';
import { useHeroes } from '@/state/heroes';

import { usePaidLessonGate } from './usePaidLesson';

const mockEnsure = jest.fn(() => Promise.resolve('ready'));
jest.mock('./appHeroes', () => ({ appHeroesPacks: () => ({ ensure: mockEnsure }) }));
jest.mock('@/content/heroesOutline', () => ({
  outlineLesson: (id: string) => (id === 'pp-2-09' ? { id, level: 2, lang: 'en', position: 9 } : null),
}));

const open = {
  status: 'active' as const, plan: 'monthly' as const, nextPlan: null, store: 'google' as const, isTest: true,
  simulated: true, renews: true, paidUntil: '2027-02-13T11:00:00.000Z', graceUntil: null,
  accessUntil: '2027-02-13T11:00:00.000Z', offlineUntil: '2027-01-20T11:00:00.000Z',
  verifiedAt: '2027-01-13T11:00:00.000Z', mine: false,
};

describe('paid lesson entry (D108, H7)', () => {
  beforeEach(() => {
    setClockForTests({ now: () => new Date('2027-01-13T12:00:00Z'), timeZone: () => 'Asia/Yerevan' });
    useHeroes.setState({ access: null, owner: null });
    mockEnsure.mockClear();
  });

  it('D108: a paid lesson without access goes to the plans, from any entry (link, repeat, dev switch)', async () => {
    const gate = (await renderHook(() => usePaidLessonGate('pp-2-09', false))).result.current;
    expect(gate).toBe('plans');
    expect(mockEnsure).not.toHaveBeenCalled();
  });

  it('D108: with access, a paid lesson not downloaded yet waits while its hero downloads', async () => {
    useHeroes.setState({ access: open, owner: null });
    const gate = (await renderHook(() => usePaidLessonGate('pp-2-09', false))).result.current;
    expect(gate).toBe('downloading');
    expect(mockEnsure).toHaveBeenCalledWith(2, expect.any(String));
  });

  it('D108: lessons on the phone, free introductions and other courses pass through', async () => {
    expect((await renderHook(() => usePaidLessonGate('pp-2-09', true))).result.current).toBe('none');
    expect((await renderHook(() => usePaidLessonGate('pp-2-01', false))).result.current).toBe('none');
    expect((await renderHook(() => usePaidLessonGate('sb-1-02', false))).result.current).toBe('none');
  });

  it('D108: after the offline week, the lesson locks again until the server checks', async () => {
    useHeroes.setState({ access: open, owner: null });
    setClockForTests({ now: () => new Date('2027-01-21T12:00:00Z'), timeZone: () => 'Asia/Yerevan' });
    expect((await renderHook(() => usePaidLessonGate('pp-2-09', false))).result.current).toBe('plans');
  });
});
