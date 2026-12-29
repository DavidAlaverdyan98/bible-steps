import { render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ThemeOverride } from '@/ui/theme';
import { personIconColors } from '@/ui/tokens';

import { PERSON_ART } from './personArt';
import { PersonIcon } from './PersonIcon';

describe('PersonIcon (D96)', () => {
  it.each(['light', 'dark'] as const)(
    'D96: the logo sits on its %s tile and is hidden from screen readers',
    async (scheme) => {
      await render(
        <ThemeOverride scheme={scheme}>
          <PersonIcon icon="harp" />
        </ThemeOverride>,
      );
      const tile = screen.getByTestId('person-icon-harp', { includeHiddenElements: true });
      expect(tile).toHaveStyle({ backgroundColor: personIconColors[scheme].tile });
      expect(tile.props.accessibilityElementsHidden).toBe(true);
    },
  );

  it('D96: every drawn logo is an icon named in content/people.json, once', () => {
    const file = JSON.parse(
      readFileSync(join(__dirname, '..', '..', '..', 'content', 'people.json'), 'utf8'),
    ) as { people: { icon: string }[] };
    const named = new Set(file.people.map((p) => p.icon));
    for (const icon of Object.keys(PERSON_ART)) expect(named.has(icon)).toBe(true);
  });

  it('AGENTS 9, R14: logos are drawings only, no text or numbers', () => {
    for (const art of Object.values(PERSON_ART)) {
      for (const shape of art) expect(shape.d).toMatch(/^[MLHVCSQTAZmlhvcsqtaz0-9.\s-]+$/);
    }
  });
});
