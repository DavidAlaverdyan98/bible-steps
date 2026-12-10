import en from '@/i18n/locales/en.json';
import hy from '@/i18n/locales/hy.json';

import { createMoments, expoHaptics, HERO_LINES, type HapticsPort } from './moments';

function setup(randomValue = 0) {
  const haptics: jest.Mocked<HapticsPort> = {
    selection: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    light: jest.fn(),
  };
  const later = jest.fn((fn: () => void) => fn());
  const moments = createMoments({ haptics, random: () => randomValue, later });
  return { haptics, later, moments };
}

function has(locale: unknown, key: string): boolean {
  const node = key
    .split('.')
    .reduce<unknown>((n, part) => (n as Record<string, unknown> | undefined)?.[part], locale);
  const plural = key
    .split('.')
    .slice(0, -1)
    .reduce<unknown>((n, part) => (n as Record<string, unknown> | undefined)?.[part], locale);
  const last = key.split('.').at(-1) ?? '';
  return (
    typeof node === 'string' ||
    typeof (plural as Record<string, unknown> | undefined)?.[`${last}_other`] === 'string'
  );
}

describe('moments', () => {
  it('D37: select gives a light tap and no line', () => {
    const { haptics, moments } = setup();
    expect(moments.select()).toEqual({ mood: 'idle', line: null, confetti: false });
    expect(haptics.selection).toHaveBeenCalledTimes(1);
  });

  it('D36, D37: a right answer is happy (a small hop) with a success haptic', () => {
    const { haptics, moments } = setup(0);
    expect(moments.correct()).toEqual({
      mood: 'happy',
      line: { key: 'hero.correct.1' },
      confetti: false,
    });
    expect(haptics.success).toHaveBeenCalled();
  });

  it('D37: a wrong answer is "oops" with a gentle warning, never sad', () => {
    const { haptics, moments } = setup(0.99);
    expect(moments.wrong()).toEqual({
      mood: 'oops',
      line: { key: 'hero.wrong.2' },
      confetti: false,
    });
    expect(haptics.warning).toHaveBeenCalled();
  });

  it('D37: a wrong pair in match pairs is a gentle warning only; the hero waits for Check', () => {
    const { haptics, moments } = setup();
    expect(moments.mismatch()).toEqual({ mood: 'idle', line: null, confetti: false });
    expect(haptics.warning).toHaveBeenCalledTimes(1);
  });

  it('D37: lesson complete celebrates with confetti, the minutes and a short success pattern', () => {
    const { haptics, later, moments } = setup(0);
    expect(moments.lessonComplete(4)).toEqual({
      mood: 'cheer',
      line: { key: 'hero.lessonComplete.1', values: { count: 4 } },
      confetti: true,
    });
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(later).toHaveBeenCalledTimes(1);
    expect(haptics.light).toHaveBeenCalledTimes(1);
  });

  it('D36, D37: completions cheer: goal met, streak extended, level and course complete', () => {
    const { moments } = setup();
    expect(moments.goalMet().mood).toBe('cheer');
    expect(moments.streakExtended().mood).toBe('cheer');
    expect(moments.streakExtended().line?.key).toBe('hero.streakExtended.1');
    // S16, D67: a level is a big moment (the hero cheers) but has no confetti; the course has.
    expect(moments.levelComplete()).toEqual({
      mood: 'cheer',
      line: { key: 'hero.levelComplete.1' },
      confetti: false,
    });
    expect(moments.courseComplete()).toEqual({
      mood: 'cheer',
      line: { key: 'hero.courseComplete.1' },
      confetti: true,
    });
  });

  it('picks every variant across the range of random values', () => {
    const keys = [0, 0.34, 0.67, 0.999].map((r) => setup(r).moments.correct().line?.key);
    expect(new Set(keys)).toEqual(new Set(HERO_LINES.correct));
  });

  it('AGENTS #8: every hero line exists in both languages', () => {
    for (const key of Object.values(HERO_LINES).flat()) {
      expect([key, has(en, key)]).toEqual([key, true]);
      expect([key, has(hy, key)]).toEqual([key, true]);
    }
  });

  it('the real haptics never throw, even where the phone has none', () => {
    expect(() => {
      expoHaptics.selection();
      expoHaptics.success();
      expoHaptics.warning();
      expoHaptics.light();
    }).not.toThrow();
  });
});
