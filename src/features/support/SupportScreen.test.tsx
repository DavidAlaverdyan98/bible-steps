import { fireEvent, render, screen } from '@testing-library/react-native';

import { localDate } from '@/domain/time.ts';
import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';

import { fakeOffers, fakeSupportInfo, type FakeSupportState } from './fakeSupportSource';
import { SupportScreen, type SupportScreenProps } from './SupportScreen';
import {
  NO_SUPPORT,
  type PurchaseResult,
  type SupportOffer,
  type SupportOffers,
} from './supportSource';

jest.setTimeout(20_000);

const day = localDate('2027-01-13');
const ready: SupportOffers = { state: 'ready', ...fakeOffers('usd') };

async function open(
  overrides: Partial<SupportScreenProps> = {},
  state: FakeSupportState = 'none',
  planStore: 'google' | 'apple' = 'google',
) {
  const props: SupportScreenProps = {
    info: state === 'none' ? NO_SUPPORT : fakeSupportInfo(state, day, false, { store: planStore }),
    offers: ready,
    store: 'google',
    onBuy: jest.fn((_offer: SupportOffer): Promise<PurchaseResult> =>
      Promise.resolve({ ok: true, value: { kind: 'monthly', lamp: 'pomegranate' } }),
    ),
    onRestore: jest.fn(() => Promise.resolve('nothing' as const)),
    onReload: jest.fn(),
    onDone: jest.fn(),
    onOpenLink: jest.fn(),
    termsUrl: 'https://example.com/terms',
    privacyUrl: 'https://example.com/privacy',
    onBack: jest.fn(),
    ...overrides,
  };
  await render(<SupportScreen {...props} />);
  return props;
}

const radio = (name: string) => screen.getByRole('radio', { name });
const checked = (name: string) => radio(name).props.accessibilityState?.checked === true;

describe('support screen (D92)', () => {
  beforeEach(async () => {
    setClockForTests({
      now: () => new Date('2027-01-13T11:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    await i18n.changeLanguage('en');
  });

  it('D92: monthly shows every amount, 1 to 500, at once with 3 chosen', async () => {
    await open();
    for (const label of ['$1', '$3', '$5', '$10', '$50', '$100', '$300', '$500']) {
      expect(radio(label)).toBeTruthy();
    }
    expect(checked('$3')).toBe(true);
    expect(screen.queryByRole('button', { name: /amounts/ })).toBeNull();
  });

  it('D92: once shows 10 to 999.99 with 30 chosen and says nothing renews', async () => {
    await open();
    await fireEvent.press(radio('Once'));
    for (const label of ['$10', '$30', '$50', '$100', '$500', '$999.99']) {
      expect(radio(label)).toBeTruthy();
    }
    expect(checked('$30')).toBe(true);
    expect(screen.getByText('You pay once and nothing renews.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Give $30 once' })).toBeTruthy();
    expect(screen.getByText('You’ll pay $30.00 through Google Play.')).toBeTruthy();
  });

  it('D92: the button names the amount; monthly says the price, renewal and how to cancel', async () => {
    const props = await open();
    expect(screen.getByText('A supporter badge on your profile')).toBeTruthy();
    expect(
      screen.getByText(
        '$3.00 renews every month until you cancel. Cancel any time in Google Play.',
      ),
    ).toBeTruthy();
    await fireEvent.press(radio('$5'));
    await fireEvent.press(screen.getByRole('button', { name: 'Support with $5 a month' }));
    expect(props.onBuy).toHaveBeenCalledWith(expect.objectContaining({ amount: 5 }));
    expect(props.onDone).toHaveBeenCalled();
  });

  it('D92: on an iPhone the words about cancelling name only the App Store', async () => {
    await open({ store: 'apple' });
    expect(screen.getByText(/Cancel any time in the App Store\./)).toBeTruthy();
    expect(screen.queryByText(/Google Play/)).toBeNull();
  });

  it('D92: 50 and above asks once more; "Choose another amount" pays nothing', async () => {
    const props = await open();
    await fireEvent.press(radio('$50'));
    await fireEvent.press(screen.getByRole('button', { name: 'Support with $50 a month' }));
    expect(props.onBuy).not.toHaveBeenCalled();
    expect(screen.getByText('Support with $50 every month?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose another amount' }));
    expect(props.onBuy).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Support with $50 a month' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, $50 every month' }));
    expect(props.onBuy).toHaveBeenCalledWith(expect.objectContaining({ amount: 50 }));
  });

  it('D92: a gift under 50 needs no extra step; 999.99 does', async () => {
    const props = await open();
    await fireEvent.press(radio('Once'));
    await fireEvent.press(screen.getByRole('button', { name: 'Give $30 once' }));
    expect(props.onBuy).toHaveBeenCalledTimes(1);
    await fireEvent.press(radio('$999.99'));
    await fireEvent.press(screen.getByRole('button', { name: 'Give $999.99 once' }));
    expect(props.onBuy).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Give $999.99 once?')).toBeTruthy();
  });

  it.each([
    ['cancelled', 'No payment was made. You can choose again any time.'],
    [
      'pending',
      'Your payment is waiting for Google Play. Your thank-you comes as soon as it’s paid.',
    ],
    ['failed', 'The payment didn’t go through. Please try again.'],
    ['offline', 'You’re offline. Connect to the internet and try again.'],
  ] as const)('D92: a %s payment gives no thank-you and says so', async (error, text) => {
    const props = await open({ onBuy: () => Promise.resolve({ ok: false, error }) });
    await fireEvent.press(screen.getByRole('button', { name: 'Support with $3 a month' }));
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(props.onDone).not.toHaveBeenCalled();
  });

  it('D92: loading and offline prices show no amounts; offline can try again', async () => {
    await open({ offers: { state: 'loading' } });
    expect(screen.getByText('Getting prices…')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: '$3' })).toBeNull();
    const props = await open({ offers: { state: 'offline' } });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(props.onReload).toHaveBeenCalled();
  });

  it('D92, D106: the store can’t load the prices: a friendly message with Try again, no amounts', async () => {
    const props = await open({ offers: { state: 'unavailable' } });
    expect(
      screen.getByText('The store couldn’t load the support options right now. Please try again.'),
    ).toBeTruthy();
    expect(screen.queryByRole('radio', { name: '$3' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Support with/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(props.onReload).toHaveBeenCalled();
  });

  it('D106: an answer with no amounts at all is a store problem too: Try again', async () => {
    const props = await open({ offers: { state: 'ready', monthly: [], once: [] } });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(props.onReload).toHaveBeenCalled();
  });

  it('D106: with the test payment source, the screen says no money is taken', async () => {
    await open({ testPayments: true });
    expect(screen.getByLabelText('Test payment, no money is taken')).toBeOnTheScreen();
  });

  it('D92: a store that sells only gifts says monthly isn’t available, never an empty price', async () => {
    const { once } = fakeOffers('usd');
    await open({ offers: { state: 'ready', monthly: [], once } });
    expect(screen.getByText('Support isn’t available on this phone right now.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Support with/ })).toBeNull();
    // What this store sells here: trying again wouldn't change it.
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await fireEvent.press(radio('Once'));
    expect(screen.getByRole('button', { name: 'Give $30 once' })).toBeTruthy();
  });

  it('D92: when the usual amount isn’t sold, the first one the store sells is chosen', async () => {
    const monthly = fakeOffers('usd').monthly.filter((o) => o.amount !== 3);
    const props = await open({ offers: { state: 'ready', monthly, once: [] } });
    expect(checked('$1')).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Support with $1 a month' }));
    expect(props.onBuy).toHaveBeenCalledWith(expect.objectContaining({ amount: 1 }));
  });

  it('D92: terms, privacy policy and Restore purchases are there', async () => {
    const props = await open();
    await fireEvent.press(screen.getByRole('link', { name: 'Terms of use' }));
    await fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));
    expect(props.onOpenLink).toHaveBeenCalledWith('https://example.com/terms');
    expect(props.onOpenLink).toHaveBeenCalledWith('https://example.com/privacy');
    await fireEvent.press(screen.getByRole('button', { name: 'Restore purchases' }));
    expect(props.onRestore).toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('There were no purchases to restore.');
  });

  it('D92: support through the other store shows the plan and no monthly buy button', async () => {
    await open({ store: 'google' }, 'active', 'apple');
    expect(screen.getByText('You already support Bible Steps')).toBeTruthy();
    expect(
      screen.getByText(
        'Your plan is $3.00 a month through the App Store. To change or cancel it, use Bible Steps on an iPhone or iPad.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /a month/ })).toBeNull();
    await fireEvent.press(radio('Once'));
    expect(screen.getByRole('button', { name: 'Give $30 once' })).toBeTruthy();
  });

  it('D92: a supporter in this store sees the plan and changes it instead of paying twice', async () => {
    await open({}, 'active', 'google');
    expect(radio('$3, Your plan')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'This is your plan' })).toBeDisabled();
    await fireEvent.press(radio('$5'));
    expect(screen.getByRole('button', { name: 'Change to $5 a month' })).toBeTruthy();
  });

  it('D92: Google plan change: the new amount starts at the next payment', async () => {
    const props = await open({}, 'active', 'google');
    await fireEvent.press(radio('$5'));
    expect(
      screen.getByText('Your new amount starts at your next payment. You never pay for two Support plans.'),
    ).toBeTruthy();
    await fireEvent.press(radio('$1'));
    expect(
      screen.getByText('Your new amount starts at your next payment. You never pay for two Support plans.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Change to $1 a month' }));
    expect(props.onDone).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ amount: 1 }),
      'next_payment',
    );
  });

  it('D92: Apple higher amount: starts now, with a refund for the unused part', async () => {
    const props = await open({ store: 'apple' }, 'active', 'apple');
    await fireEvent.press(radio('$5'));
    expect(
      screen.getByText(
        'Your new amount starts today, and you get a refund from the App Store for the unused part of this month. You never pay for two Support plans.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Change to $5 a month' }));
    expect(props.onDone).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ amount: 5 }),
      'now_refund',
    );
  });

  it('D92: Apple lower amount: starts at the next renewal', async () => {
    const props = await open({ store: 'apple' }, 'active', 'apple');
    await fireEvent.press(radio('$1'));
    expect(
      screen.getByText(
        'Your new amount starts when your plan renews. You never pay for two Support plans.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Change to $1 a month' }));
    expect(props.onDone).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ amount: 1 }),
      'next_renewal',
    );
  });

  it('D92: a first monthly plan is not a plan change', async () => {
    const props = await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Support with $3 a month' }));
    expect(props.onDone).toHaveBeenCalledWith(expect.anything(), expect.anything(), null);
  });

  it('D92: long store prices still show in full', async () => {
    await open({ offers: { state: 'ready', ...fakeOffers('long') } });
    expect(radio('AMD 1,170')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Support with AMD 1,170 a month' })).toBeTruthy();
  });

  it('D92: the words say support, never donate or charity', async () => {
    const en = JSON.stringify(i18n.getResourceBundle('en', 'translation'));
    expect(en).not.toMatch(/donat|charit/i);
    const hy = JSON.stringify(i18n.getResourceBundle('hy', 'translation'));
    expect(hy).not.toMatch(/նվիրատվ|բարեգործ/);
  });
});
