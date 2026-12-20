import { render, screen, userEvent } from '@testing-library/react-native';

import { AVATAR_IDS } from '@/domain/avatars.ts';
import { i18n, setUiLanguage } from '@/i18n';

import { ComponentGallery } from './ComponentGallery';

jest.setTimeout(20000);

afterEach(() => setUiLanguage('en'));

describe('ComponentGallery (S25)', () => {
  it('D83: shows the sixteen Christian symbols with distinct translated labels', async () => {
    await render(<ComponentGallery theme="light" onThemeChange={() => {}} />);
    const names = [
      'Dove',
      'Mount Ararat',
      'Fish (Ichthys)',
      'Star of Bethlehem',
      'Olive branch',
      'Anchor',
      'Open Bible',
      'Grapes and vine',
      'Lamb',
      'Wheat',
      'Bread and fish',
      'Lily',
      'Oil lamp',
      'Scroll',
      'Shepherd’s staff',
      'Pomegranate',
    ];
    for (const name of names) expect(screen.getByRole('image', { name })).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Հայերեն' }));
    const translated = AVATAR_IDS.map((id) => i18n.t(`profile.avatars.${id}`));
    expect(new Set(translated).size).toBe(16);
    for (const name of translated) expect(screen.getByRole('image', { name })).toBeOnTheScreen();
  });

  it('shows every hero mood and switches theme and language', async () => {
    const onThemeChange = jest.fn();
    await render(<ComponentGallery theme="dark" onThemeChange={onThemeChange} />);
    for (const mood of [
      'idle',
      'wave',
      'happy',
      'cheer',
      'oops',
      'thinking',
      'reading',
      'sleepy',
    ]) {
      expect(
        screen.getAllByTestId(`hero-${mood}`, { includeHiddenElements: true }).length,
      ).toBeGreaterThan(0);
    }
    await userEvent.press(screen.getByRole('button', { name: 'Light' }));
    expect(onThemeChange).toHaveBeenCalledWith('light');

    await userEvent.press(screen.getByRole('button', { name: 'Հայերեն' }));
    expect(i18n.language).toBe('hy');
    expect(
      await screen.findByRole('header', { name: 'Բաղադրիչների ցուցադրություն' }),
    ).toBeOnTheScreen();
  });

  it('R4: shows the road pills, all four lamp states, a sunrise and a waiting level', async () => {
    await render(<ComponentGallery theme="dark" onThemeChange={() => {}} />);
    const title = i18n.t('dev.sampleLesson');
    expect(screen.getByRole('button', { name: 'Simple Bible. Switch course' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Streak: 7 days')).toBeOnTheScreen();
    expect(screen.getByText('1 of 4 lamps lit')).toBeOnTheScreen();
    expect(screen.getByText('4 of 4 lamps lit')).toBeOnTheScreen();
    expect(screen.getByText(i18n.t('path.notDownloaded'))).toBeOnTheScreen();
    for (const [index, state] of (['done', 'current', 'unlocked', 'locked'] as const).entries()) {
      const button = screen.getByRole('button', {
        name:
          i18n.t(`path.${state}`, { title, number: index + 1 }) +
          (state === 'locked' ? ', ' + i18n.t('ui.stone.milestone') : ''),
      });
      if (state === 'locked') expect(button).toBeDisabled();
      else expect(button).toBeEnabled();
    }
  });

  it('lets you answer an option and check it', async () => {
    await render(<ComponentGallery theme="system" onThemeChange={() => {}} />);
    await userEvent.press(screen.getByRole('radio', { name: 'Nazareth, option 2 of 3' }));
    // The OptionCard section's Check comes first; the exercise samples have their own.
    const [check] = screen.getAllByRole('button', { name: 'Check' });
    if (!check) throw new Error('no Check');
    await userEvent.press(check);
    expect(
      screen.getByRole('radio', { name: 'Nazareth, option 2 of 3, your answer, not right' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('radio', { name: 'Bethlehem, option 1 of 3, the right answer' }),
    ).toBeOnTheScreen();
  });

  it('R15: samples of match pairs, put in order and fill the gap', async () => {
    await render(<ComponentGallery theme="system" onThemeChange={() => {}} />);
    expect(screen.getByText('Match each animal with a word.')).toBeOnTheScreen();
    expect(screen.getByText('Put the morning in order.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('radio', { name: /^green,/ }));
    expect(screen.getByLabelText('Sentence: Grass is green in spring.')).toBeOnTheScreen();
    const checks = screen.getAllByRole('button', { name: 'Check' });
    const last = checks.at(-1);
    if (!last) throw new Error('no Check');
    await userEvent.press(last);
    expect(screen.getByText('Right!')).toBeOnTheScreen();
  });

  it('S08, D36: opens both feedback panels with the real actions', async () => {
    await render(<ComponentGallery theme="dark" onThemeChange={jest.fn()} />);
    await userEvent.press(screen.getByRole('button', { name: 'Right answer sheet' }));
    expect(screen.getByRole('header', { name: 'Correct!' })).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await userEvent.press(screen.getByRole('button', { name: 'Wrong answer sheet' }));
    expect(screen.getByRole('header', { name: 'Not quite' })).toBeOnTheScreen();
    expect(screen.getByText(i18n.t('dev.sampleExplanation'))).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByText(i18n.t('dev.sampleExplanation'))).toBeNull();
  });

  it('S14: shows course progress, the active badge and an available course in both languages', async () => {
    await render(<ComponentGallery theme="dark" onThemeChange={jest.fn()} />);
    expect(screen.getByText('7 of 15 lamps lit')).toBeOnTheScreen();
    expect(screen.getByText('Learning now')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add Apologetics' })).toBeEnabled();
    await userEvent.press(screen.getByRole('button', { name: 'Հայերեն' }));
    expect(screen.getByText(i18n.t('courses.learning'))).toBeOnTheScreen();
    expect(screen.getByText(i18n.t('path.litOf', { count: 7, total: 15 }))).toBeOnTheScreen();
  });

  it('S10: shows the Me parts: week lamps, stats and course progress', async () => {
    await render(<ComponentGallery theme="light" onThemeChange={() => {}} />);
    expect(screen.getByLabelText('Wednesday: no lesson')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Sunday: a lesson done').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('146 minutes of learning')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Minutes of learning: shown after the next sync'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Simple Bible: 7 of 15 lessons')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Edit profile' })).toBeOnTheScreen();
  });

  it('S05, D85: the tab bar sample moves its pill to the tapped tab', async () => {
    await render(<ComponentGallery theme="dark" onThemeChange={() => {}} />);
    expect(screen.getByRole('tab', { name: 'Learn', selected: true })).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('tab', { name: 'Me' }));
    expect(screen.getByRole('tab', { name: 'Me', selected: true })).toBeOnTheScreen();
    expect(screen.getAllByTestId('tab-pill')).toHaveLength(1);
  });
});
