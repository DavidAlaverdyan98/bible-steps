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

// jest-expo reports Expo Go; tests run as the app's own build unless they say otherwise (D97).
jest.mock('@/lib/expoGo', () => ({ inExpoGo: jest.fn(() => false) }));

// The native sign-in sheets don't exist in Jest. Screens get sign-in through props; tests pass fakes.
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signIn: jest.fn(),
    signOut: jest.fn(),
  },
  isCancelledResponse: () => false,
  isErrorWithCode: () => false,
  isSuccessResponse: () => false,
  statusCodes: {},
}));
jest.mock('expo-apple-authentication', () => {
  // The native button, as a plain pressable with the props a screen reader gets.
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    isAvailableAsync: () => Promise.resolve(false),
    signInAsync: jest.fn(),
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1, SIGN_UP: 2 },
    AppleAuthenticationButtonStyle: { WHITE: 0, WHITE_OUTLINE: 1, BLACK: 2 },
    AppleAuthenticationButton: (props: {
      onPress: () => void;
      accessibilityLabel?: string;
      accessibilityState?: { disabled?: boolean };
      buttonType: number;
      buttonStyle: number;
    }) =>
      createElement(Pressable, {
        accessibilityRole: 'button',
        accessibilityLabel: props.accessibilityLabel,
        accessibilityState: props.accessibilityState,
        disabled: props.accessibilityState?.disabled,
        onPress: props.onPress,
        testID: `apple-button-${props.buttonType}-${props.buttonStyle}`,
      }),
  };
});
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn(() => ({
    seekTo: jest.fn(() => Promise.resolve()),
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
  })),
}));

setUpTests();
initI18n('en');
