import { render, screen, userEvent } from '@testing-library/react-native';

import { HomePlaceholder } from './HomePlaceholder';

describe('HomePlaceholder', () => {
  it('shows the app name as a heading', async () => {
    await render(<HomePlaceholder />);
    expect(screen.getByRole('header', { name: 'Bible Steps' })).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens the gallery in development', async () => {
    const onOpenGallery = jest.fn();
    await render(<HomePlaceholder onOpenGallery={onOpenGallery} />);
    await userEvent.press(screen.getByRole('button', { name: 'Component gallery (development)' }));
    expect(onOpenGallery).toHaveBeenCalled();
  });
});
