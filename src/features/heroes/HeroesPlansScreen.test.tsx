import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as RN from 'react-native';

import type { HeroesAccessInfo } from '@/api/heroesApi';
import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';

import { fakeHeroesOffers } from './fakeHeroesStore';
import { HeroesPlansScreen, type HeroesPlansProps } from './HeroesPlansScreen';

jest.setTimeout(20_000);

const ready = { state: 'ready' as const, offers: fakeHeroesOffers() };

async function open(overrides: Partial<HeroesPlansProps> = {}) {
  const props: HeroesPlansProps = {
    offers: ready,
    access: null,
    store: 'google',
    onBuy: jest.fn(() => Promise.resolve('active' as const)),
    onRestore: jest.fn(() => Promise.resolve('nothing' as const)),
    onReload: jest.fn(),
    onManage: jest.fn(),
    onOpenLink: jest.fn(),
    termsUrl: 'https://example.com/terms',
    privacyUrl: 'https://example.com/privacy',
    onBack: jest.fn(),
    ...overrides,
  };
  await render(<HeroesPlansScreen {...props} />);
  return props;
}

const access = (over: Partial<HeroesAccessInfo> = {}): HeroesAccessInfo => ({
  status: 'active',
  plan: 'monthly',
  nextPlan: null,
  store: 'google',
  isTest: true,
  simulated: true,
  renews: true,
  paidUntil: '2027-02-13T11:00:00.000Z',
  graceUntil: null,
  accessUntil: '2027-02-13T11:00:00.000Z',
  offlineUntil: '2027-01-20T11:00:00.000Z',
  verifiedAt: '2027-01-13T11:00:00.000Z',
  mine: false,
  ...over,
});

const radio = (plan: string) => screen.getByRole('radio', { name: new RegExp(`^${plan},`) });

describe('Bible Heroes plans (D108, H8)', () => {
  beforeEach(async () => {
    setClockForTests({ now: () => new Date('2027-01-13T11:00:00Z'), timeZone: () => 'Asia/Yerevan' });
    await i18n.changeLanguage('en');
  });

  it('D108: three plans from the store, monthly chosen first, the yearly saving against 12 months', async () => {
    const props = await open();
    expect(radio('Monthly').props.accessibilityState).toMatchObject({ checked: true });
    expect(radio('Every 3 months').props.accessibilityState).toMatchObject({ checked: false });
    // $1.99 × 12 = $23.88 against $15.99: 33% (rounded down).
    expect(screen.getByText('Save 33%')).toBeOnTheScreen();
    expect(screen.getByText(/Renews at \$1\.99 every month until you cancel/)).toBeOnTheScreen();
    await fireEvent.press(radio('Yearly'));
    expect(screen.getByText(/Renews at \$15\.99 every year/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Subscribe for $15.99' }));
    await waitFor(() => expect(props.onBuy).toHaveBeenCalledWith(expect.objectContaining({ plan: 'yearly' })));
    expect(await screen.findByText('Thank you! Every hero’s story is open.')).toBeOnTheScreen();
  });

  it('D108: no saving is shown when it is not real (other currency or not cheaper)', async () => {
    const offers = fakeHeroesOffers().map((o) =>
      o.plan === 'yearly' ? { ...o, amount: { price: 15.99, currency: 'EUR' } } : o,
    );
    await open({ offers: { state: 'ready', offers } });
    expect(screen.queryByText(/^Save/)).toBeNull();
  });

  it('D108: explains what it opens, free courses, optional sign-in, cancelling; restore, terms and privacy', async () => {
    const props = await open();
    for (const key of ['perkStories', 'perkPractice', 'perkOffline', 'perkFree', 'signInNote', 'intro'] as const) {
      expect(screen.getByText(i18n.t(`heroes.${key}`))).toBeOnTheScreen();
    }
    expect(screen.getByText(i18n.t('heroes.howToCancel', { store: 'Google Play' }))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Restore purchases' }));
    expect(await screen.findByText('No Bible Heroes subscription was found.')).toBeOnTheScreen();
    expect(props.onRestore).toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Terms of use'));
    expect(props.onOpenLink).toHaveBeenCalledWith('https://example.com/terms');
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('courses.back') }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('D108: without prices, restore and try again still work', async () => {
    const props = await open({ offers: { state: 'offline' } });
    expect(screen.queryByRole('radio')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('support.tryAgain') }));
    expect(props.onReload).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Restore purchases' })).toBeEnabled();
  });

  it('D108: the current plan, its next change and the store page; a plan in the other store is managed there', async () => {
    const props = await open({ access: access({ status: 'cancelled', nextPlan: 'yearly' }) });
    expect(screen.getByText(/^Monthly\. Cancelled: lessons stay open until/)).toBeOnTheScreen();
    expect(screen.getByText('Changes to Yearly at the next renewal.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'This is your plan' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Manage in Google Play' }));
    expect(props.onManage).toHaveBeenCalled();

    await open({ access: access({ store: 'apple' }) });
    expect(screen.getByText('Your plan is through the App Store. Change or cancel it there.')).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('D108: an ended plan says progress is kept and offers the plans again', async () => {
    await open({ access: access({ status: 'expired', accessUntil: null, offlineUntil: null }) });
    expect(screen.getByText('Your plan has ended. Your progress is kept.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Subscribe for $1.99' })).toBeEnabled();
  });

  it('D106: simulated payments are labelled, with store events for the test plan', async () => {
    const onSimulate = jest.fn(() => Promise.resolve('saved' as const));
    const onForgetTest = jest.fn(() => Promise.resolve());
    await open({ testPayments: true, onSimulate, onForgetTest });
    expect(screen.getByLabelText(i18n.t('support.testPayment'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Refund' }));
    expect(onSimulate).toHaveBeenLastCalledWith('refund', 'monthly');
    expect(await screen.findByText('Done. The plan was updated.')).toBeOnTheScreen();
    await fireEvent.press(radio('Every 3 months'));
    await fireEvent.press(screen.getByRole('button', { name: 'Change to the chosen plan' }));
    expect(onSimulate).toHaveBeenLastCalledWith('change_plan', 'quarterly');
    await fireEvent.press(screen.getByRole('button', { name: 'Forget this phone’s test purchase' }));
    expect(onForgetTest).toHaveBeenCalled();
  });

  it('D106: without the test label there are no store events, even if given', async () => {
    await open({ onSimulate: jest.fn(), onForgetTest: jest.fn() });
    expect(screen.queryByRole('button', { name: 'Refund' })).toBeNull();
  });

  it.each(['hy', 'en', 'ru'] as const)('Accessibility: 200% text on a small phone, all texts translated (%s)', async (l) => {
    jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 2 });
    await i18n.changeLanguage(l);
    await open();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByText(i18n.t('heroes.heading'))).toBeOnTheScreen();
    expect(screen.queryByText(/heroes\./)).toBeNull();
  });
});
