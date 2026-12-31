import { render, screen } from '@testing-library/react-native';
import * as RN from 'react-native';

import type { LocalDate } from '@/domain/time.ts';
import { i18n } from '@/i18n';
import { ThemeOverride } from '@/ui/theme';
import { radius, sizes, type ColorScheme } from '@/ui/tokens';

import { ProfileRow } from './ProfileRow';

afterEach(async () => {
  jest.restoreAllMocks();
  await i18n.changeLanguage('en');
});

const HY_FROM = [
  'հունվարից',
  'փետրվարից',
  'մարտից',
  'ապրիլից',
  'մայիսից',
  'հունիսից',
  'հուլիսից',
  'օգոստոսից',
  'սեպտեմբերից',
  'հոկտեմբերից',
  'նոյեմբերից',
  'դեկտեմբերից',
];
const EN_MONTH = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

type Node = { type: unknown; props: { style?: RN.StyleProp<RN.ViewStyle> }; children: unknown[] };

/** The flattened style of every View inside a node. */
function viewStyles(node: unknown): RN.ViewStyle[] {
  if (typeof node !== 'object' || node === null || !('children' in node)) return [];
  const n = node as Node;
  const own = n.type === 'View' ? [RN.StyleSheet.flatten(n.props.style) ?? {}] : [];
  return [...own, ...n.children.flatMap(viewStyles)];
}

const day = (month: number) => `2026-${String(month).padStart(2, '0')}-15` as LocalDate;

describe('ProfileRow, "Learning since" (D86, D68)', () => {
  it.each(HY_FROM.map((word, i) => [i + 1, word] as const))(
    'D68: Armenian month %i joins "from" to the month without a hyphen: %s',
    async (month, word) => {
      await i18n.changeLanguage('hy');
      await render(<ProfileRow username="ani" avatarId={null} firstDay={day(month)} />);
      const line = screen.getByText(/^Սովորում եմ/);
      expect(line).toHaveTextContent(`Սովորում եմ 2026 թ\u2024 ${word}`, { exact: true });
      expect(line).not.toHaveTextContent(/-ից/);
    },
  );

  it.each(EN_MONTH.map((name, i) => [i + 1, name] as const))(
    'D86: English month %i reads "Learning since %s 2026"',
    async (month, name) => {
      await render(<ProfileRow username="ani" avatarId={null} firstDay={day(month)} />);
      expect(screen.getByText(`Learning since ${name} 2026`)).toBeOnTheScreen();
    },
  );
});

describe('ProfileRow, the profile picture', () => {
  it.each<[number, ColorScheme]>([
    [320, 'light'],
    [320, 'dark'],
    [390, 'dark'],
  ])(
    'D83: at %i dp with 200%% text in the %s theme, the round picture has no square frame',
    async (width, scheme) => {
      jest
        .spyOn(RN, 'useWindowDimensions')
        .mockReturnValue({ width, height: 640, fontScale: 2, scale: 2 });
      await i18n.changeLanguage('hy');
      await render(
        <ThemeOverride scheme={scheme}>
          <ProfileRow
            username="ani"
            avatarId="sunrise"
            firstDay={day(12)}
            onEdit={jest.fn()}
            supporter
          />
        </ThemeOverride>,
      );
      expect(screen.queryByTestId('avatar-empty')).toBeNull();
      // One picture-sized box: the picture's own. No frame around it to clip it.
      const row = screen.getByTestId('profile-row');
      const boxes = viewStyles(row).filter((style) => style.width === sizes.avatar.l);
      expect(boxes).toHaveLength(1);
      expect(boxes[0]).not.toHaveProperty('borderWidth');
      expect(row).toHaveStyle({ flexWrap: 'wrap' });
      expect(screen.getByText(/^Սովորում եմ/)).toHaveProp('maxFontSizeMultiplier', 2);
    },
  );

  it('D83: no picture yet: a round frame of the same size', async () => {
    await render(<ProfileRow username={null} avatarId={null} firstDay={null} />);
    expect(screen.getByTestId('avatar-empty')).toHaveStyle({
      width: sizes.avatar.l,
      height: sizes.avatar.l,
      borderRadius: radius.round,
    });
  });
});
