import { render, screen, within } from '@testing-library/react-native';
import * as RN from 'react-native';

import { localDate } from '@/domain/time.ts';
import { weekLamps } from '@/domain/week.ts';
import { i18n } from '@/i18n';
import { HERO_ASPECT } from '@/ui/hero/Hero';
import { ThemeOverride } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

import { StreakWeekCard } from './StreakWeekCard';

afterEach(async () => {
  jest.restoreAllMocks();
  await i18n.changeLanguage('en');
});

it.each([280, 320, 390, 768])(
  'D87, D28: seven flexible Armenian days at %i dp with 200%% text',
  async (width) => {
    jest
      .spyOn(RN, 'useWindowDimensions')
      .mockReturnValue({ width, height: 640, fontScale: 2, scale: 2 });
    await i18n.changeLanguage('hy');
    const week = weekLamps(localDate('2027-01-13'), (date) => date === '2027-01-11');
    await render(
      <ThemeOverride scheme="dark">
        <StreakWeekCard streak={1} week={week} />
      </ThemeOverride>,
    );
    const row = screen.getByLabelText('Այս շաբաթ');
    expect(row).toHaveStyle({ flexDirection: 'row', flexWrap: 'nowrap' });
    const days = within(row).getAllByLabelText(/՝/);
    expect(days).toHaveLength(7);
    expect(days[0]).toHaveProp('accessibilityLabel', 'Երկուշաբթի՝ դաս է անցած');
    expect(days[6]).toHaveProp('accessibilityLabel', 'Կիրակի՝ այս շաբաթ, ավելի ուշ');
    const short = ['Երկ', 'Երք', 'Չրք', 'Հնգ', 'Ուր', 'Շբթ', 'Կիր'];
    for (const [index, day] of days.entries()) {
      expect(day).toHaveStyle({ flex: 1, minWidth: 0 });
      const label = within(day).getByText(/^[Ա-և]+$/);
      expect(label).toHaveTextContent(short[index]!, { exact: true });
      expect(label).toHaveStyle({ width: '100%' });
      expect(label).toHaveProp('numberOfLines', 1);
      expect(label).toHaveProp('adjustsFontSizeToFit', true);
      expect(label).toHaveProp('maxFontSizeMultiplier', 2);
    }
  },
);

it('D87, D68: the lit streak uses Armenian full stops in the card and its spoken label', async () => {
  await i18n.changeLanguage('hy');
  const today = localDate('2027-01-13');
  await render(<StreakWeekCard streak={1} week={weekLamps(today, (date) => date === today)} />);
  const line = 'Ձեր ճրագը վառվում է\u0589 Կհանդիպենք վաղը\u0589';
  expect(screen.getByText(line)).toBeOnTheScreen();
  expect(screen.getByLabelText('Անընդմեջ օրեր՝ 1\u0589 ' + line)).toBeOnTheScreen();
});

it.each([
  ['idle', false],
  ['happy', true],
] as const)(
  'S10: the %s lamp is drawn bigger, centred in the old box, so the card keeps its size',
  async (mood, lit) => {
    const today = localDate('2027-01-13');
    await render(<StreakWeekCard streak={1} week={weekLamps(today, (d) => lit && d === today)} />);
    const box = screen.getByTestId('streak-hero', { includeHiddenElements: true });
    const drawing = screen.getByTestId('streak-hero-drawing', { includeHiddenElements: true });
    const road = sizes.hero.road;
    const big = sizes.hero.streak;
    expect(big).toBeGreaterThan(road);
    expect(box).toHaveStyle({ width: road, height: road * HERO_ASPECT });
    expect(drawing).toHaveStyle({
      position: 'absolute',
      left: (road - big) / 2,
      top: ((road - big) * HERO_ASPECT) / 2,
      width: big,
      height: big * HERO_ASPECT,
    });
    expect(screen.getByTestId(`hero-${mood}`, { includeHiddenElements: true })).toBeOnTheScreen();
    // It spreads at most into the card's padding on the left, and stays clear of the words.
    expect((big - road) / 2).toBeLessThan(spacing.l);
  },
);
