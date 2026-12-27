import { fireEvent, render, screen } from '@testing-library/react-native';
import { i18n, setUiLanguage } from '@/i18n';
import { RoadTabBar } from './RoadTabBar';
import { ThemeOverride } from './theme';
import { StyleSheet } from 'react-native';
import { roadColors, roadSizes, sizes, spacing } from './tokens';

const routes = ['index', 'courses', 'friends', 'me'].map((name) => ({ name, key: name + '-key' }));
const insets = { bottom: 30, top: 0, left: 0, right: 0 };

afterEach(() => setUiLanguage('en'));

it.each([
  ['en', 'dark'],
  ['hy', 'light'],
] as const)(
  'S05, D85: %s labels, targets, selected colour and pill, router events (%s theme)',
  async (lang, scheme) => {
    const c = roadColors[scheme];
    await setUiLanguage(lang);
    const emit = jest.fn().mockReturnValue({ defaultPrevented: false });
    const navigateToTab = jest.fn();
    const labels = [
      i18n.t('tabs.home'),
      i18n.t('tabs.courses'),
      i18n.t('tabs.friends'),
      i18n.t('tabs.me'),
    ];
    expect(labels[0]).toBe(lang === 'en' ? 'Learn' : 'Սովորել');
    const descriptors = Object.fromEntries(
      routes.map(({ key }, i) => [key, { options: { title: labels[i] } }]),
    );
    const tabs = (index: number) => (
      <ThemeOverride scheme={scheme}>
        <RoadTabBar
          state={{ index, routes }}
          insets={insets}
          emitter={{ emit }}
          navigateToTab={navigateToTab}
          descriptors={descriptors}
        />
      </ThemeOverride>
    );
    const view = await render(tabs(0));
    expect(screen.getByTestId('road-tabs')).toHaveStyle({
      paddingBottom: 30,
      backgroundColor: c.tabBar,
    });
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    // One pill, behind the selected icon only.
    expect(screen.getAllByTestId('tab-pill')).toHaveLength(1);
    expect(screen.getByTestId('tab-pill')).toHaveStyle({ backgroundColor: c.tabPill });
    for (const [i, label] of labels.entries()) {
      const tab = screen.getByRole('tab', { name: label, selected: i === 0 });
      expect(tab).toHaveStyle({ minWidth: sizes.touchTarget, minHeight: sizes.touchTarget });
      expect(screen.getByText(label)).toHaveStyle({ color: i === 0 ? c.tabActive : c.tabMuted });
      expect(screen.getByText(label).props.maxFontSizeMultiplier).toBe(2);
    }
    expect(sizes.touchTarget).toBeGreaterThanOrEqual(48);
    const friends = screen.getByRole('tab', { name: i18n.t('tabs.friends') });
    await fireEvent(friends, 'longPress');
    expect(emit).toHaveBeenCalledWith({ type: 'tabLongPress', target: 'friends-key' });
    await fireEvent.press(screen.getByRole('tab', { selected: true }));
    emit.mockReturnValueOnce({ defaultPrevented: true });
    await fireEvent.press(friends);
    expect(navigateToTab).not.toHaveBeenCalled();
    await fireEvent.press(friends);
    expect(navigateToTab).toHaveBeenCalledWith('friends-key');
    await view.rerender(tabs(2));
    expect(
      screen.getByRole('tab', { name: i18n.t('tabs.friends'), selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByText(i18n.t('tabs.friends'))).toHaveStyle({ color: c.tabActive });
  },
);

it('S05: every tab gets the same round pill, an equal share of the bar and never a clipped pill', async () => {
  // A long label next to a short one: the old bar sized tabs by their labels.
  const descriptors = Object.fromEntries(
    routes.map(({ key }, i) => [
      key,
      { options: { title: ['Սովորել', 'Դասընթացներ և ավելին', 'Ընկերներ', 'Ես'][i] } },
    ]),
  );
  const styles = [];
  for (const index of [0, 1, 2, 3]) {
    const view = await render(
      <RoadTabBar
        state={{ index, routes }}
        insets={insets}
        emitter={{ emit: jest.fn() }}
        navigateToTab={jest.fn()}
        descriptors={descriptors}
      />,
    );
    // Four slots of one size; the selected one is coloured.
    expect(screen.getAllByTestId('tab-pill-slot')).toHaveLength(3);
    const pill = StyleSheet.flatten(screen.getByTestId('tab-pill').props.style);
    const slot = StyleSheet.flatten(screen.getAllByTestId('tab-pill-slot')[0]!.props.style);
    expect(pill.width).toBe(slot.width);
    expect(pill.height).toBe(slot.height);
    expect(pill.flexShrink).toBe(0);
    expect(pill.borderRadius).toBe(roadSizes.tabPillHeight / 2);
    const { backgroundColor: _, ...shape } = pill;
    styles.push(shape);
    for (const tab of screen.getAllByRole('tab')) {
      expect(tab).toHaveStyle({ flexGrow: 1, flexBasis: 0 });
    }
    await view.unmount();
  }
  expect(new Set(styles.map((s) => JSON.stringify(s))).size).toBe(1);
  // Four equal tabs on the narrowest phone leave room for the pill.
  expect((320 - 4 * 2 * spacing.xs) / 4).toBeGreaterThan(roadSizes.tabPillWidth);
});
