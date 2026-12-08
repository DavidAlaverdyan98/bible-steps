import { setUpTests } from 'react-native-reanimated';

import { initI18n } from '@/i18n';

// Safe-area sizes come from the phone; Jest uses the library's official mock.
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

// Jest has no SQLite: the saved stores use an in-memory key-value store instead.
jest.mock('expo-sqlite/kv-store', () => {
  const { memoryKeyValue } =
    jest.requireActual<typeof import('@/data/keyValue')>('@/data/keyValue');
  return { __esModule: true, default: memoryKeyValue() };
});

setUpTests();
initI18n('en');
