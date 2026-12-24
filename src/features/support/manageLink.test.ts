import { Linking } from 'react-native';

import { MANAGE_URLS, openManagePage } from './manageLink';

describe('Manage or cancel (D92)', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['google', 'https://play.google.com/store/account/subscriptions'],
    ['apple', 'https://apps.apple.com/account/subscriptions'],
  ] as const)('D92: a %s plan opens that store’s subscriptions page', async (store, url) => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    expect(await openManagePage(store)).toBe(true);
    expect(open).toHaveBeenCalledWith(url);
    expect(MANAGE_URLS[store]).toBe(url);
  });

  it('D92: if the page cannot open, it says so instead of doing nothing', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    expect(await openManagePage('google')).toBe(false);
  });
});
