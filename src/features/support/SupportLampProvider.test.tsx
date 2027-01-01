import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { SIGNED_OUT, useAccount } from '@/state/account';
import { useLampChoice } from '@/state/lampChoice';
import { useLampStyle } from '@/ui/hero/LampStyleContext';

import { useFakeSupport, type FakeSupportState } from './fakeSupportSource';
import { chooseLamp, useSupportFlagOverride } from './useSupport';
import { OriginalLamp, SupportLampProvider } from './SupportLampProvider';

/** Shows the lamp every hero here would wear. */
function Probe() {
  return <Text testID="lamp">{useLampStyle()}</Text>;
}

async function lampWith(state: FakeSupportState, flag: boolean | null, inner = false) {
  useFakeSupport.setState({ state, badgeVisible: false });
  useSupportFlagOverride.setState({ override: flag });
  await render(
    <SupportLampProvider>
      {inner ? (
        <OriginalLamp>
          <Probe />
        </OriginalLamp>
      ) : (
        <Probe />
      )}
    </SupportLampProvider>,
  );
  return screen.getByTestId('lamp').props.children as string;
}

describe('the hero wears the signed-in user’s lamp (D92)', () => {
  beforeEach(() => {
    useAccount.setState({ ...SIGNED_OUT });
    useAccount.getState().signedIn('user-1', null, 'none');
    useLampChoice.setState({ byUser: {} });
    chooseLamp('apricot');
  });
  afterEach(() => {
    useSupportFlagOverride.setState({ override: null });
    useFakeSupport.setState({ state: 'none', badgeVisible: false });
  });

  it('D92: with support turned off (development switch), every hero is the original lamp', async () => {
    expect(useLampChoice.getState().byUser).toEqual({ 'user-1': 'apricot' });
    expect(await lampWith('active', false)).toBe('original');
  });

  it('D92: support on, a supporter’s chosen lamp is worn everywhere', async () => {
    expect(await lampWith('active', null)).toBe('apricot');
    expect(await lampWith('active', true)).toBe('apricot');
  });

  it('D92: after support ended, a collected lamp can still be worn', async () => {
    expect(await lampWith('ended', true)).toBe('apricot');
  });

  it('D92: a saved lamp that is not collected shows the original', async () => {
    expect(await lampWith('none', true)).toBe('original');
  });

  it('D92: another account on the same phone does not get the lamp', async () => {
    useAccount.getState().signedIn('user-2', null, 'none');
    expect(await lampWith('active', true)).toBe('original');
  });

  it('D92: signed out, the hero is the original lamp', async () => {
    useAccount.setState({ ...SIGNED_OUT });
    expect(await lampWith('active', true)).toBe('original');
  });

  it('D92: sign-up and onboarding always show the original lamp', async () => {
    expect(await lampWith('active', true, true)).toBe('original');
  });
});
