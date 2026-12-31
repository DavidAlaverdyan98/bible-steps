import { requireOptionalNativeModule } from 'expo';

import { inExpoGo } from '@/lib/expoGo';
import { log } from '@/lib/log';

import { createPayments } from './payments';
import { IAP_NATIVE_MODULE, loadStorePort, resetStorePortForTests } from './loadStore';

jest.mock('expo', () => ({
  ...jest.requireActual<object>('expo'),
  requireOptionalNativeModule: jest.fn(),
}));
jest.mock('./iapPort', () => ({
  iapPort: (store: string) => ({ store, offers: jest.fn(), manage: jest.fn() }),
}));

const nativeModule = jest.mocked(requireOptionalNativeModule);

describe('loading the store (D92)', () => {
  beforeEach(() => resetStorePortForTests());
  afterEach(() => {
    jest.mocked(inExpoGo).mockReturnValue(false);
    nativeModule.mockReset();
  });

  it('D92: an older development build without the payment module opens and hides real payments', async () => {
    nativeModule.mockReturnValue(null);
    const warn = jest.spyOn(log, 'warn').mockImplementation(() => undefined);
    expect(loadStorePort('google')).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('ExpoIap'));
    warn.mockRestore();
    expect(nativeModule).toHaveBeenCalledWith(IAP_NATIVE_MODULE);
    // With no store, prices say "not available", so the Support card stays hidden.
    const payments = createPayments({ port: null, api: null, userId: () => 'u' });
    await payments.loadOffers();
    expect(payments.state.getState().offers).toEqual({ state: 'unavailable' });
  });

  it('D92: Expo Go never loads the payment module', () => {
    jest.mocked(inExpoGo).mockReturnValue(true);
    nativeModule.mockReturnValue({});
    expect(loadStorePort('apple')).toBeNull();
    expect(nativeModule).not.toHaveBeenCalled();
  });

  it('D92: a build with the payment module gets this phone’s store, loaded once', () => {
    nativeModule.mockReturnValue({});
    const port = loadStorePort('apple');
    expect(port?.store).toBe('apple');
    expect(loadStorePort('apple')).toBe(port);
    expect(nativeModule).toHaveBeenCalledTimes(1);
  });
});
