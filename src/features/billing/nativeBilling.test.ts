import {
  finishTransaction,
  getAvailablePurchases,
  getPendingTransactionsIOS,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  type Purchase,
  type PurchaseIOS,
  type ExpoPurchaseError,
} from 'expo-iap';

import type { VerifyOutcome } from '@/domain/supportPayments.ts';
import { iapPort } from '../support/iapPort';
import { heroesPort } from './heroesPort';

jest.mock('expo-iap', () => ({
  initConnection: jest.fn(async () => true),
  purchaseUpdatedListener: jest.fn(() => ({ remove: jest.fn() })),
  purchaseErrorListener: jest.fn(() => ({ remove: jest.fn() })),
  requestPurchase: jest.fn(async () => null),
  restorePurchases: jest.fn(async () => undefined),
  finishTransaction: jest.fn(async () => undefined),
  getAvailablePurchases: jest.fn(async () => []),
  getPendingTransactionsIOS: jest.fn(async () => []),
}));

const purchase = (productId: string, state = 'purchased') =>
  ({
    id: '20270101',
    productId,
    purchaseToken: 'proof-' + productId,
    purchaseState: state,
    currentPlanId: 'monthly-5',
  }) as Purchase;
const now = '2027-01-01';
const running = { status: 'active' as const, paidUntil: '2027-02-01', graceUntil: null };
const hero = purchase('bibleheroes.monthly');
const support = purchase('supporter.monthly.5');

beforeEach(() => {
  jest.mocked(finishTransaction).mockClear();
  jest.mocked(requestPurchase).mockClear();
});

it('D108: iPhone resumes unfinished transactions and checks the latest renewal in each chain', async () => {
  const verify = jest.fn(async (): Promise<VerifyOutcome> => 'saved');
  const heroes = heroesPort({ store: 'apple', verify, onError: jest.fn() });
  const earlier = {
    ...hero,
    id: '1',
    transactionDate: 1,
    purchaseToken: 'older',
    originalTransactionIdentifierIOS: '1',
  };
  const current = { ...earlier, id: '2', transactionDate: 2, purchaseToken: 'latest' };
  const open = { ...earlier, id: '3', purchaseToken: 'unfinished' } as PurchaseIOS;
  jest.mocked(getAvailablePurchases).mockResolvedValueOnce([current, earlier]);
  jest.mocked(getPendingTransactionsIOS).mockResolvedValueOnce([open]);
  expect(await heroes.resume()).toEqual(['saved', 'saved']);
  expect(verify).toHaveBeenCalledWith({ store: 'apple', signedTransaction: 'latest' });
  expect(verify).toHaveBeenCalledWith({ store: 'apple', signedTransaction: 'unfinished' });
});

it('D108: one listener routes simultaneous restores, ignores unrelated items and finishes only saved purchases', async () => {
  const onSupport = jest.fn();
  const onSupportError = jest.fn();
  const port = iapPort('apple');
  const stopSupport = port.listen(onSupport, onSupportError);
  const verify = jest.fn(async (): Promise<VerifyOutcome> => 'saved');
  const onError = jest.fn();
  const heroes = heroesPort({ store: 'apple', verify, onError });
  const stopHeroes = heroes.start();
  expect(initConnection).toHaveBeenCalledTimes(1);
  expect(purchaseUpdatedListener).toHaveBeenCalledTimes(1);
  expect(purchaseErrorListener).toHaveBeenCalledTimes(1);
  const update = jest.mocked(purchaseUpdatedListener).mock.calls[0]![0];
  const error = jest.mocked(purchaseErrorListener).mock.calls[0]![0];
  update(support);
  update(purchase('unknown'));
  update(purchase('bibleheroes.monthly', 'pending'));
  expect(onSupport).toHaveBeenCalledTimes(1);
  expect(verify).not.toHaveBeenCalled();
  jest.mocked(getAvailablePurchases).mockResolvedValue([hero, support, purchase('unknown')]);
  const [owned, restored] = await Promise.all([port.owned(), heroes.resume(true)]);
  expect(restorePurchases).toHaveBeenCalledTimes(1);
  expect(getAvailablePurchases).toHaveBeenCalledWith({ onlyIncludeActiveItemsIOS: false });
  expect(owned.map((p) => p.productId)).toEqual([support.productId]);
  expect(restored).toEqual(['saved']);
  expect(verify).toHaveBeenCalledWith({ store: 'apple', signedTransaction: hero.purchaseToken });
  expect(finishTransaction).toHaveBeenCalledTimes(1);
  expect(finishTransaction).toHaveBeenCalledWith({ purchase: hero, isConsumable: false });

  await heroes.buy({ id: hero.productId, basePlan: null }, { plans: [], now });
  error({ code: 'user-cancelled' } as ExpoPurchaseError);
  expect(onError).toHaveBeenCalledWith('user-cancelled');
  expect(onSupportError).not.toHaveBeenCalled();
  verify.mockResolvedValue('offline');
  update(hero);
  update(hero);
  await Promise.resolve();
  expect(verify).toHaveBeenCalledTimes(2);
  expect(finishTransaction).toHaveBeenCalledTimes(1);
  const listener = jest.mocked(purchaseUpdatedListener).mock.results[0]!.value;
  stopSupport();
  expect(listener.remove).not.toHaveBeenCalled();
  stopHeroes();
  expect(listener.remove).toHaveBeenCalledTimes(1);
});

it('D108: Google uses only the Heroes token for changes, blocks cross-store purchases and retries interrupted verification', async () => {
  const verify = jest.fn(async (): Promise<VerifyOutcome> => 'saved');
  const port = heroesPort({ store: 'google', verify, onError: jest.fn() });
  const stop = port.start();
  const offer = { id: 'bibleheroes', basePlan: 'yearly', offerToken: 'year' };
  const old = purchase('bibleheroes');
  jest.mocked(getAvailablePurchases).mockResolvedValue([purchase('supporter'), old]);
  expect(await port.buy(offer, { now, plans: [{ ...running, store: 'apple' }] })).toBe(
    'manage_other_store',
  );
  expect(await port.buy(offer, { now, plans: [] })).toBe('restore');
  expect(requestPurchase).not.toHaveBeenCalled();
  expect(await port.buy(offer, { now, plans: [{ ...running, store: 'google' }] })).toBe(
    'requested',
  );
  expect(requestPurchase).toHaveBeenCalledWith(
    expect.objectContaining({
      request: {
        google: expect.objectContaining({
          purchaseToken: old.purchaseToken,
          subscriptionProductReplacementParams: {
            oldProductId: 'bibleheroes',
            replacementMode: 'without-proration',
          },
        }),
      },
    }),
  );
  verify.mockResolvedValueOnce('offline');
  expect(await port.resume()).toEqual(['offline']);
  expect(finishTransaction).not.toHaveBeenCalled();
  expect(await port.resume()).toEqual(['saved']);
  expect(verify).toHaveBeenCalledWith({ store: 'google', purchaseToken: old.purchaseToken });
  expect(finishTransaction).not.toHaveBeenCalled();
  stop();
});
