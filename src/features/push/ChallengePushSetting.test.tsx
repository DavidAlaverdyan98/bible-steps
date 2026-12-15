import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { i18n } from '@/i18n';

import { ChallengePushSetting } from './ChallengePushSetting';

const mockPermission = jest.fn<Promise<string>, []>();
jest.mock('@/lib/notifications', () => ({
  notificationPermission: () => mockPermission(),
}));

describe('Me → Challenge notifications (R40)', () => {
  beforeEach(async () => {
    mockPermission.mockResolvedValue('granted');
    await i18n.changeLanguage('en');
  });

  it('R40: on unless muted, and turning it off saves the choice', async () => {
    const onChange = jest.fn(() => Promise.resolve(true));
    await render(<ChallengePushSetting muted={false} onChange={onChange} />);
    const toggle = screen.getByRole('switch', { name: 'Challenge notifications' });
    expect(toggle).toHaveProp('value', true);
    await fireEvent(toggle, 'valueChange', false);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('R40: if saving fails, the switch goes back and says so', async () => {
    await render(<ChallengePushSetting muted onChange={() => Promise.resolve(false)} />);
    const toggle = screen.getByRole('switch', { name: 'Challenge notifications' });
    expect(toggle).toHaveProp('value', false);
    await fireEvent(toggle, 'valueChange', true);
    await waitFor(() =>
      expect(screen.getByText("Couldn't save this setting. Please try again.")).toBeOnTheScreen(),
    );
    expect(screen.getByRole('switch', { name: 'Challenge notifications' })).toHaveProp(
      'value',
      false,
    );
  });

  it('R40: when the phone blocks notifications, it says so and offers the settings', async () => {
    mockPermission.mockResolvedValue('denied');
    await render(<ChallengePushSetting muted={false} onChange={() => Promise.resolve(true)} />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Open settings' })).toBeOnTheScreen(),
    );
  });

  it('R40: in Armenian too', async () => {
    await i18n.changeLanguage('hy');
    await render(<ChallengePushSetting muted={false} onChange={() => Promise.resolve(true)} />);
    expect(screen.getByRole('switch', { name: 'Մարտահրավերների ծանուցումներ' })).toBeOnTheScreen();
    await i18n.changeLanguage('en');
  });
});
