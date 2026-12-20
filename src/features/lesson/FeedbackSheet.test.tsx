import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { i18n, setUiLanguage } from '@/i18n';
import { ThemeOverride } from '@/ui/theme';
import { motion } from '@/ui/tokens';

import { FeedbackSheet } from './FeedbackSheet';
import { quietMoments } from './testing';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => true,
}));

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  setUiLanguage('en');
});

it.each([
  { correct: false, lang: 'hy', scheme: 'light' },
  { correct: true, lang: 'en', scheme: 'dark' },
] as const)(
  'D36, D37: reduced motion keeps the result, announcement and action ($lang)',
  async ({ correct, lang, scheme }) => {
    jest.useFakeTimers();
    setUiLanguage(lang);
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => {})
      .mockClear();
    const focus = jest
      .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation(() => {})
      .mockClear();
    const onContinue = jest.fn();
    const rightAnswer = i18n.t('dev.sampleGapOptions1');
    const explain = i18n.t('dev.sampleExplanation').repeat(20);
    await render(
      <ThemeOverride scheme={scheme}>
        <FeedbackSheet
          checked={{
            feedback: {
              exerciseId: 'sample',
              correct,
              correctResponse: { type: 'fill_gap', choice: 0 },
              explain,
              willRepeat: !correct,
              rightInARow: correct ? 3 : 0,
            },
            moment: correct ? quietMoments.correct() : quietMoments.wrong(),
          }}
          rightAnswer={rightAnswer}
          onContinue={onContinue}
        />
      </ThemeOverride>,
    );
    const title = i18n.t(correct ? 'lesson.correct' : 'lesson.notQuite');
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
    const spoken = announce.mock.calls[0]?.[0];
    expect(spoken).toContain(title);
    if (correct) {
      expect(spoken).toContain(i18n.t('lesson.threeInARow'));
      expect(screen.queryByText(explain)).toBeNull();
    } else {
      expect(spoken).toContain(rightAnswer);
      expect(spoken).toContain(explain);
      expect(spoken).toContain(i18n.t('lesson.comesBack'));
      expect(screen.getByText(rightAnswer)).toBeOnTheScreen();
    }
    await act(() => jest.advanceTimersByTime(motion.correct));
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
    await fireEvent.press(
      screen.getByRole('button', { name: i18n.t(correct ? 'common.continue' : 'lesson.gotIt') }),
    );
    expect(onContinue).toHaveBeenCalledTimes(1);
  },
);
