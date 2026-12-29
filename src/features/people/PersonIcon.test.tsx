import { render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ThemeOverride } from '@/ui/theme';
import { personIconColors } from '@/ui/tokens';

import { PERSON_ART } from './personArt';
import { PersonIcon } from './PersonIcon';

describe('PersonIcon (D98)', () => {
  it.each(['light', 'dark'] as const)(
    'D98: the logo sits on its %s tile and is hidden from screen readers',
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

  it('D98: every person in content/people.json has a logo', () => {
    const file = JSON.parse(
      readFileSync(join(__dirname, '..', '..', '..', 'content', 'people.json'), 'utf8'),
    ) as { people: { icon: string }[] };
    for (const p of file.people) expect(PERSON_ART[p.icon]).toBeDefined();
  });

  it('D98: all 36 people have their logo drawn, ready for the new people.json', () => {
    expect(Object.keys(PERSON_ART)).toHaveLength(36);
  });

  it('D98: no two logos are the same drawing', () => {
    const drawings = Object.values(PERSON_ART).map((art) => art.map((s) => s.d).join('|'));
    expect(new Set(drawings).size).toBe(drawings.length);
  });

  it('AGENTS 9, R14: logos are drawings only, no text or numbers', () => {
    for (const art of Object.values(PERSON_ART)) {
      for (const shape of art) expect(shape.d).toMatch(/^[MLHVCSQTAZmlhvcsqtaz0-9.\s-]+$/);
    }
  });
});
