import { render, screen } from '@testing-library/react-native';

import { AVATAR_IDS } from '@/domain/avatars.ts';

import { Avatar } from './Avatar';
import { ThemeOverride } from './theme';

describe('R26: Avatar component', () => {
  it.each(['light', 'dark'] as const)(
    'renders all 16 preset avatars in %s mode',
    async (scheme) => {
      await render(
        <ThemeOverride scheme={scheme}>
          {AVATAR_IDS.map((id) => (
            <Avatar key={id} id={id} size="m" accessibilityLabel={`Avatar: ${id}`} />
          ))}
        </ThemeOverride>,
      );
      for (const id of AVATAR_IDS) {
        expect(screen.getByLabelText(`Avatar: ${id}`)).toBeOnTheScreen();
      }
    },
  );
});
