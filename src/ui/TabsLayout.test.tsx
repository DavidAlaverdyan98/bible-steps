import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '@/app/(tabs)/_layout';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

// The real layout and the real Tabs navigator; the four screens are stand-ins so the test is about
// the tab bar, not the screens.
const stub = (name: string) =>
  function StubScreen() {
    return <Text>{name} screen</Text>;
  };
const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': stub('home'),
  '(tabs)/courses': stub('courses'),
  '(tabs)/friends': stub('friends'),
  '(tabs)/me': stub('me'),
};

jest.setTimeout(20_000);

describe('the tabs layout', () => {
  beforeEach(async () => {
    useAccount.setState(SIGNED_OUT);
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    await i18n.changeLanguage('en');
  });

  it('S05: renders the road tab bar inside the real Tabs navigator and switches tabs', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText('home screen')).toBeOnTheScreen();
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    expect(screen.getByRole('tab', { name: 'Learn', selected: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Friends' }));
    expect(screen).toHavePathname('/friends');
    expect(screen.getByRole('tab', { name: 'Friends', selected: true })).toBeOnTheScreen();
  });
});
