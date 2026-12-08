import { setUpTests } from 'react-native-reanimated';

import { initI18n } from '@/i18n';

// Safe-area sizes come from the phone; Jest uses the library's official mock.
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

setUpTests();
initI18n('en');
