import en from '@/i18n/locales/en.json';
import hy from '@/i18n/locales/hy.json';

import {
  createMoments,
  expoHaptics,
  HERO_LINES,
  type HapticsPort,
  type SoundsPort,
} from './moments';

function setup(randomValue = 0, soundOn = true) {
  const haptics: jest.Mocked<HapticsPort> = {
    selection: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    light: jest.fn(),
  };
  const sounds: jest.Mocked<SoundsPort> = { play: jest.fn() };
  let enabled = soundOn;
  const later = jest.fn((fn: () => void) => fn());
  const moments = createMoments({
    haptics,
    sounds,
    soundEnabled: () => enabled,
    random: () => randomValue,
    later,
  });
  return {
    haptics,
    sounds,
    later,
    moments,
    setSoundEnabled: (v: boolean) => {
      enabled = v;
    },
  };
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
  it('D37: select gives a light tap, tap sound and no line', () => {
    const { haptics, sounds, moments } = setup();
    expect(moments.select()).toEqual({ mood: 'idle', line: null, confetti: false });
    expect(haptics.selection).toHaveBeenCalledTimes(1);
    expect(sounds.play).toHaveBeenCalledWith('tap');
  });

  it('D36, D37: a right answer is happy (a small hop) with success haptic and correct sound', () => {
    const { haptics, sounds, moments } = setup(0);
    expect(moments.correct()).toEqual({
      mood: 'happy',
      line: { key: 'hero.correct.1' },
      confetti: false,
    });
    expect(haptics.success).toHaveBeenCalled();
    expect(sounds.play).toHaveBeenCalledWith('correct');
  });

  it('D37: a wrong answer is "oops" with a gentle warning and muted knock, never sad', () => {
    const { haptics, sounds, moments } = setup(0.99);
    expect(moments.wrong()).toEqual({
      mood: 'oops',
      line: { key: 'hero.wrong.2' },
      confetti: false,
    });
    expect(haptics.warning).toHaveBeenCalled();
    expect(sounds.play).toHaveBeenCalledWith('wrong');
  });

  it('D37: a wrong pair in match pairs is a gentle warning and muted knock; hero waits for Check', () => {
    const { haptics, sounds, moments } = setup();
    expect(moments.mismatch()).toEqual({ mood: 'idle', line: null, confetti: false });
    expect(haptics.warning).toHaveBeenCalledTimes(1);
    expect(sounds.play).toHaveBeenCalledWith('mismatch');
  });

  it('D37: lesson complete celebrates with confetti, minutes, success pattern and sound', () => {
    const { haptics, sounds, later, moments } = setup(0);
    expect(moments.lessonComplete(4)).toEqual({
      mood: 'cheer',
      line: { key: 'hero.lessonComplete.1', values: { count: 4 } },
      confetti: true,
    });
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(later).toHaveBeenCalledTimes(1);
    expect(haptics.light).toHaveBeenCalledTimes(1);
    expect(sounds.play).toHaveBeenCalledWith('lessonComplete');
  });

  it('D37: Practice completion keeps the minute-based line and never says "Lesson done"', () => {
    const { moments } = setup(0.99);
    expect(moments.lessonComplete(3, false).line?.key).toBe('hero.lessonComplete.2');
    expect(moments.lessonComplete(3, true)).toEqual({
      mood: 'cheer',
      line: { key: 'hero.lessonComplete.1', values: { count: 3 } },
      confetti: true,
    });
  });

  it('D36, D37, D71, D73: D91: goal, streak, level and course each get their own sound', () => {
    const { sounds, moments } = setup();
    expect(moments.goalMet()).toEqual({
      mood: 'cheer',
      line: { key: 'hero.goalMet.1' },
      confetti: true,
    });
    expect(sounds.play).toHaveBeenLastCalledWith('goalMet');

    expect(moments.streakExtended()).toEqual({
      mood: 'cheer',
      line: { key: 'hero.streakExtended.1' },
      confetti: true,
    });
    expect(sounds.play).toHaveBeenLastCalledWith('streak');

    // S16, D67: a level is a big moment (the hero cheers) with no confetti; the course has.
    expect(moments.levelComplete()).toEqual({
      mood: 'cheer',
      line: { key: 'hero.levelComplete.1' },
      confetti: false,
    });
    expect(sounds.play).toHaveBeenLastCalledWith('levelComplete');

    expect(moments.courseComplete()).toEqual({
      mood: 'cheer',
      line: { key: 'hero.courseComplete.1' },
      confetti: true,
    });
    expect(sounds.play).toHaveBeenLastCalledWith('courseComplete');
    expect(sounds.play).toHaveBeenCalledTimes(4);
  });

  it('D91: small actions and social events respect the switch and use distinct cues', () => {
    const { moments, sounds, setSoundEnabled } = setup();
    const trigger = () => {
      moments.button();
      moments.select('match');
      moments.select('place');
      moments.sheetOpen();
      moments.unlock();
      moments.friend();
      moments.challengeDone();
      moments.reminder();
      moments.mismatch();
      moments.goalMet();
      moments.courseComplete();
    };
    trigger();
    expect(sounds.play.mock.calls.flat()).toEqual([
      'button',
      'match',
      'place',
      'sheetOpen',
      'unlock',
      'friend',
      'challengeDone',
      'reminder',
      'mismatch',
      'goalMet',
      'courseComplete',
    ]);
    setSoundEnabled(false);
    trigger();
    expect(sounds.play).toHaveBeenCalledTimes(11);
  });

  it('D37: turning Sound effects off silences every sound while keeping haptics', () => {
    const { haptics, sounds, moments, setSoundEnabled } = setup(0, false);
    moments.select();
    moments.correct();
    moments.wrong();
    moments.lessonComplete(4);
    moments.streakExtended();
    moments.levelComplete();
    expect(sounds.play).not.toHaveBeenCalled();
    expect(haptics.selection).toHaveBeenCalledTimes(1);
    expect(haptics.success).toHaveBeenCalled();

    setSoundEnabled(true);
    moments.correct();
    expect(sounds.play).toHaveBeenCalledTimes(1);
    expect(sounds.play).toHaveBeenCalledWith('correct');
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
