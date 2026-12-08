import { render, screen } from '@testing-library/react-native';

import { HomePlaceholder } from './HomePlaceholder';

describe('HomePlaceholder', () => {
  it('shows the app name as a heading', async () => {
    await render(<HomePlaceholder />);
    expect(screen.getByRole('header', { name: 'Bible Steps' })).toBeOnTheScreen();
  });
});
