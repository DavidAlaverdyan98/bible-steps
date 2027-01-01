import { fireEvent, render, screen } from '@testing-library/react-native';

import { localDate } from '@/domain/time.ts';
import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';
import type { LampStyleId } from '@/ui/hero/lampStyles';

import { fakeSupportInfo, type FakeSupportState } from './fakeSupportSource';
import { MyLampsScreen } from './MyLampsScreen';

jest.setTimeout(15000);

const day = localDate('2027-01-13');

async function lamps(
  state: FakeSupportState,
  inUse: LampStyleId = 'original',
  saves = true,
  opens = true,
) {
  const onChoose = jest.fn();
  const onBadgeVisible = jest.fn((_visible: boolean) => Promise.resolve(saves));
  const onBack = jest.fn();
  const onManage = jest.fn(() => Promise.resolve(opens));
  await render(
    <MyLampsScreen
      info={fakeSupportInfo(state, day, false)}
      inUse={inUse}
      onChoose={onChoose}
      onBadgeVisible={onBadgeVisible}
      onManage={onManage}
      otherStoreName={null}
      onBack={onBack}
    />,
  );
  return { onChoose, onBadgeVisible, onBack, onManage };
}

const manage = () => screen.queryByRole('link', { name: 'Manage or cancel' });
const badgeSwitch = () => screen.queryByLabelText('Show my badge to others');

describe('My lamps (D92)', () => {
  beforeEach(async () => {
    setClockForTests({
      now: () => new Date('2027-01-13T11:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    await i18n.changeLanguage('en');
  });
  afterEach(() => setClockForTests(null));

  it('D92: a supporter sees every collected lamp, the one in use and the next lamp', async () => {
    await lamps('active', 'apricot');
    expect(screen.getByRole('radio', { name: 'Original, Always yours' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Pomegranate, Month 1' })).toBeOnTheScreen();
    const apricot = screen.getByRole('radio', { name: 'Apricot, In use' });
    expect(apricot).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Lake Sevan, New this month' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Next lamp, In 12 days')).toBeOnTheScreen();
    expect(screen.getByText('Supporter · $3 a month')).toBeOnTheScreen();
    expect(manage()).toBeOnTheScreen();
  });

  it('D92: choosing a lamp passes it on', async () => {
    const { onChoose } = await lamps('active');
    await fireEvent.press(screen.getByRole('radio', { name: 'Lake Sevan, New this month' }));
    expect(onChoose).toHaveBeenCalledWith('sevan');
  });

  it('D92: the badge switch is off by default and can be turned on', async () => {
    const { onBadgeVisible } = await lamps('active');
    const toggle = badgeSwitch();
    expect(toggle).toHaveProp('value', false);
    if (toggle) await fireEvent(toggle, 'valueChange', true);
    expect(onBadgeVisible).toHaveBeenCalledWith(true);
  });

  it('D92: if saving the badge setting fails, the switch goes back and says so', async () => {
    await lamps('active', 'original', false);
    const toggle = badgeSwitch();
    if (toggle) await fireEvent(toggle, 'valueChange', true);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your badge setting couldn’t be saved. Please try again.',
    );
    expect(badgeSwitch()).toHaveProp('value', false);
  });

  it('D92: cancelled in the paid period shows the end date instead of the next lamp', async () => {
    await lamps('cancelled');
    expect(screen.getByLabelText('Support ends, January 25, 2027')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Next lamp/)).toBeNull();
    expect(badgeSwitch()).toBeOnTheScreen();
    expect(manage()).toBeOnTheScreen();
  });

  it('D92: when support ended the lamps stay and can be chosen; nothing else shows', async () => {
    const { onChoose } = await lamps('ended');
    expect(manage()).toBeNull();
    expect(badgeSwitch()).toBeNull();
    expect(screen.queryByText(/a month/)).toBeNull();
    expect(screen.queryByLabelText(/^Next lamp/)).toBeNull();
    expect(screen.queryByText('New this month')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Lake Sevan, Month 3' }));
    expect(onChoose).toHaveBeenCalledWith('sevan');
  });

  it('Back goes back', async () => {
    const { onBack } = await lamps('active');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('D92: Manage or cancel opens the store page; if it cannot, a short message says so', async () => {
    const opened = await lamps('active');
    await fireEvent.press(screen.getByRole('link', { name: 'Manage or cancel' }));
    expect(opened.onManage).toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
    await lamps('active', 'original', true, false);
    await fireEvent.press(screen.getByRole('link', { name: 'Manage or cancel' }));
    expect(
      await screen.findByText('The subscriptions page couldn’t open. Please try again.'),
    ).toBeTruthy();
  });
});
