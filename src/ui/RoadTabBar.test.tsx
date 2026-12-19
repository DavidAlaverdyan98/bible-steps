import { fireEvent, render, screen } from '@testing-library/react-native';
import { i18n, setUiLanguage } from '@/i18n';
import { RoadTabBar } from './RoadTabBar';
import { ThemeOverride } from './theme';
import { roadColors, sizes } from './tokens';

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
