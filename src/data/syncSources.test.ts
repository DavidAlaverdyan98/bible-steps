import type { NetworkStateEvent } from 'expo-network';

import { appSyncSources } from './syncSources';

const mockRemove = jest.fn();
let mockListener: ((event: NetworkStateEvent) => void) | null = null;

jest.mock('expo-network', () => ({
  addNetworkStateListener: jest.fn((fn: (event: NetworkStateEvent) => void) => {
    mockListener = fn;
    return { remove: mockRemove };
  }),
}));

describe('appSyncSources', () => {
  beforeEach(() => {
    mockRemove.mockClear();
    mockListener = null;
  });

  it('D62: onNetworkBack wires expo-network through whenBack and removes the listener on stop', () => {
    const run = jest.fn();
    const stop = appSyncSources.onNetworkBack(run);
    expect(mockListener).not.toBeNull();
    mockListener?.({ isConnected: false, isInternetReachable: false });
    expect(run).not.toHaveBeenCalled();
    mockListener?.({ isConnected: true, isInternetReachable: true });
    expect(run).toHaveBeenCalledTimes(1);
    mockListener?.({ isConnected: true, isInternetReachable: true });
    expect(run).toHaveBeenCalledTimes(1);
    stop();
    expect(mockRemove).toHaveBeenCalledTimes(1);
  });
});
