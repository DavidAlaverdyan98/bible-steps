import { contrastRatio } from '../contrast';
import { SUPPORTER_LAMP_IDS } from '@/domain/supportPurchase.ts';

import { colors, heroColors } from '../tokens';
import { DEFAULT_LAMP_STYLE, LAMP_STYLES, lampStyle } from './lampStyles';

const HEX = /^#[0-9A-F]{6}$/;

describe('lamp styles (D92)', () => {
  it('D92: the original lamp and the six supporter lamps, original first and by default', () => {
    expect(LAMP_STYLES.map((s) => s.id)).toEqual([
      'original',
      'pomegranate',
      'apricot',
      'sevan',
      'stone',
      'stars',
      'olive',
    ]);
    expect(DEFAULT_LAMP_STYLE).toBe('original');
    expect(lampStyle('sevan').name.en).toBe('Lake Sevan');
  });

  it('D92: the server gives lamps in LAMP_STYLES order, skipping the original', () => {
    expect([...SUPPORTER_LAMP_IDS]).toEqual(
      LAMP_STYLES.map((s) => s.id).filter((id) => id !== DEFAULT_LAMP_STYLE),
    );
  });

  it('D92: ids are unique and every style is named in English and Armenian', () => {
    expect(new Set(LAMP_STYLES.map((s) => s.id)).size).toBe(LAMP_STYLES.length);
    for (const { name } of LAMP_STYLES) {
      expect(name.en.trim()).not.toBe('');
      expect(name.hy).toMatch(/[\u0531-\u0587]/);
    }
    expect(new Set(LAMP_STYLES.map((s) => s.name.hy)).size).toBe(LAMP_STYLES.length);
  });

  it('D92: original keeps today’s colours exactly', () => {
    expect(lampStyle('original').colors).toEqual({
      body: '#1C7ED6',
      edge: '#1864AB',
      highlight: '#4DABF7',
      brow: '#0B3C6E',
      collar: '#FAB005',
      collarShade: '#E8A200',
      accent: '#4DABF7',
      zzz: '#1864AB',
    });
    expect(lampStyle('original').pattern).toEqual({ kind: 'plain' });
  });

  it('D92: every colour is a #RRGGBB value and no style touches the flame', () => {
    const flame = [heroColors.flameOuter, heroColors.flameMiddle, heroColors.flameCore];
    for (const style of LAMP_STYLES) {
      const patternColors = Object.entries(style.pattern).filter(([key]) => key !== 'kind');
      for (const colour of [...Object.values(style.colors), ...patternColors.map(([, v]) => v)]) {
        expect(colour).toMatch(HEX);
      }
      expect(Object.keys(style.colors)).not.toContain('flame');
      // The body is never the flame's colour, so the streak's flame always stands out.
      expect(flame).not.toContain(style.colors.body);
    }
  });

  it.each(LAMP_STYLES)(
    'D92: $id thought dots, wave lines and z’s show by day and night',
    (style) => {
      for (const scheme of ['light', 'dark'] as const) {
        for (const colour of [style.colors.accent, style.colors.zzz]) {
          // As visible as the original lamp's own (decorative, not text).
          expect(contrastRatio(colour, colors[scheme].background)).toBeGreaterThanOrEqual(2.4);
        }
      }
    },
  );

  it('D92: the sparkles stay gold whatever the collar is', () => {
    expect(heroColors.gold).toBe('#FAB005');
    expect(lampStyle('apricot').colors.collar).not.toBe(heroColors.gold);
  });
});
