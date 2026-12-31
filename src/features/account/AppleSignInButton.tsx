import * as AppleAuthentication from 'expo-apple-authentication';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/theme';
import { disabledOpacity, radius, sizes } from '@/ui/tokens';

type AppleSignInButtonProps = {
  /** The label screen readers say, in the app's language (the button draws Apple's own words). */
  label: string;
  /** Sign up (first account) or sign in (S01): Apple's wording for each. */
  signUp: boolean;
  disabled: boolean;
  onPress: () => void;
};

/**
 * Apple's own "Sign in with Apple" button (App Store Review Guideline 4.8, Apple's Human Interface
 * Guidelines; audit issue 16): drawn by iOS in the phone's language, black by day, white at night.
 * Disabled until the consent boxes are ticked (R27): faded, not pressable.
 */
export function AppleSignInButton({ label, signUp, disabled, onPress }: AppleSignInButtonProps) {
  const { scheme } = useTheme();
  return (
    <View pointerEvents={disabled ? 'none' : 'auto'} style={disabled ? styles.disabled : undefined}>
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={
          signUp
            ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
            : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
        }
        buttonStyle={
          scheme === 'dark'
            ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
            : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
        }
        cornerRadius={radius.m}
        style={styles.button}
        onPress={onPress}
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  button: { width: '100%', height: sizes.buttonMinHeight },
  disabled: { opacity: disabledOpacity },
});
