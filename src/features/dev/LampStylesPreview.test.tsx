import { render, screen, userEvent } from '@testing-library/react-native';

import { LAMP_STYLES } from '@/ui/hero/lampStyles';
import { HERO_MOODS } from '@/ui/hero/moods';

import { LampStylesPreview } from './LampStylesPreview';

jest.setTimeout(30000);

describe('LampStylesPreview (D92, development only)', () => {
  it('D92: shows every lamp style in every mood, the small sizes and the badge', async () => {
    await render(<LampStylesPreview scheme="dark" onSchemeChange={() => {}} />);
    for (const style of LAMP_STYLES) expect(screen.getByText(style.name.en)).toBeOnTheScreen();
    for (const mood of HERO_MOODS) {
      expect(screen.getAllByTestId(`hero-${mood}`, { includeHiddenElements: true })).toHaveLength(
        LAMP_STYLES.length + (mood === 'idle' || mood === 'wave' ? LAMP_STYLES.length : 0),
      );
    }
    expect(screen.getAllByRole('image', { name: 'Supporter' })).toHaveLength(5);
  });

  it('D92: switches between day and night', async () => {
    const onSchemeChange = jest.fn();
    await render(<LampStylesPreview scheme="dark" onSchemeChange={onSchemeChange} />);
    await userEvent.press(screen.getByRole('button', { name: 'Light' }));
    expect(onSchemeChange).toHaveBeenCalledWith('light');
  });
});
