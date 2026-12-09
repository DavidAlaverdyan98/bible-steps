import { render, screen, userEvent } from '@testing-library/react-native';

import { i18n, setUiLanguage } from '@/i18n';

import { ComponentGallery } from './ComponentGallery';

jest.setTimeout(20000);

afterEach(() => setUiLanguage('en'));

describe('ComponentGallery (S25)', () => {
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
});
