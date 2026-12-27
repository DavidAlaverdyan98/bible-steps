import { fireEvent, render, screen } from '@testing-library/react-native';
import { i18n, setUiLanguage } from '@/i18n';
import { RoadTabBar } from './RoadTabBar';
import { ThemeOverride } from './theme';
import { Dimensions, StyleSheet } from 'react-native';
import { roadColors, roadSizes, sizes, typography } from './tokens';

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
      expect(screen.getByText(label).props.maxFontSizeMultiplier).toBe(
        roadSizes.tabLabelMaxFontScale,
      );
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

it('S05: every tab gets the same round pill, never a clipped one', async () => {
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
    await view.unmount();
  }
  expect(new Set(styles.map((s) => JSON.stringify(s))).size).toBe(1);
});

it('D94: tabs take their measured label widths, share one font size and keep the bar height', async () => {
  const bar = (labels: string[], index: number, barWidth: number) => {
    const descriptors = Object.fromEntries(
      routes.map(({ key }, i) => [key, { options: { title: labels[i] } }]),
    );
    return (
      <RoadTabBar
        state={{ index, routes }}
        insets={insets}
        emitter={{ emit: jest.fn() }}
        navigateToTab={jest.fn()}
        descriptors={descriptors}
      />
    );
  };
  const layout = (width: number) => ({
    nativeEvent: { layout: { width, height: 18, x: 0, y: 0 } },
  });
  // Widths a phone measures for the bold labels at 100% text.
  const hy = ['Սովորել', 'Դասընթացներ', 'Ընկերներ', 'Ես'];
  const hyWidths = [56, 104, 68, 18];
  const view = await render(bar(hy, 0, 360));
  // Before measuring: no label shown yet, so nothing wraps for a frame.
  expect(StyleSheet.flatten(screen.getByText('Դասընթացներ').props.style).opacity).toBe(0);
  await fireEvent(screen.getByTestId('road-tabs'), 'layout', layout(360));
  const measures = screen.getAllByTestId('tab-label-measure', { includeHiddenElements: true });
  for (const [i, m] of measures.entries()) await fireEvent(m, 'layout', layout(hyWidths[i]!));
  const widths = () =>
    screen.getAllByRole('tab').map((t) => StyleSheet.flatten(t.props.style).width as number);
  const sizesOf = (labels: string[]) =>
    labels.map((l) => StyleSheet.flatten(screen.getByText(l).props.style));
  const rowHeights = () =>
    screen.getAllByTestId('tab-label-row').map((r) => StyleSheet.flatten(r.props.style).height);
  const hyTabs = widths();
  expect(hyTabs.reduce((a, b) => a + b, 0)).toBeCloseTo(360, 6);
  // "Դասընթացներ" gets the widest tab; the others share the rest.
  expect(hyTabs[1]).toBe(Math.max(...hyTabs));
  expect(hyTabs[1]! - 2 * 4).toBeGreaterThanOrEqual(104 + roadSizes.tabLabelSlack);
  for (const s of sizesOf(hy)) {
    expect(s.opacity).toBeUndefined();
    expect(s.fontSize).toBe(typography.caption.fontSize);
  }
  const height = rowHeights();
  // The label row is one line high at the phone's text size, capped at 130%.
  const textScale = Math.min(Dimensions.get('window').fontScale, roadSizes.tabLabelMaxFontScale);
  expect(new Set(height)).toEqual(new Set([Math.ceil(typography.caption.lineHeight * textScale)]));
  // Another tab selected: the same widths and the same height.
  await view.rerender(bar(hy, 1, 360));
  expect(widths()).toEqual(hyTabs);
  expect(rowHeights()).toEqual(height);
  // A narrow bar: every label shrinks by the same factor, and the height stays.
  await fireEvent(screen.getByTestId('road-tabs'), 'layout', layout(300));
  const shrunk = sizesOf(hy).map((s) => s.fontSize as number);
  expect(new Set(shrunk).size).toBe(1);
  expect(shrunk[0]).toBeLessThan(typography.caption.fontSize);
  expect(widths().reduce((a, b) => a + b, 0)).toBeCloseTo(300, 6);
  expect(rowHeights()).toEqual(height);
  // Another language: the same height once measured.
  const en = ['Learn', 'Courses', 'Friends', 'Me'];
  await view.rerender(bar(en, 1, 300));
  const enMeasures = screen.getAllByTestId('tab-label-measure', { includeHiddenElements: true });
  for (const [i, m] of enMeasures.entries())
    await fireEvent(m, 'layout', layout([38, 52, 49, 20][i]!));
  expect(rowHeights()).toEqual(height);
  for (const s of sizesOf(en)) expect(s.fontSize).toBe(typography.caption.fontSize);
});
