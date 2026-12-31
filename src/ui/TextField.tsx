import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import {
  borderWidth,
  fontFamilyFor,
  maxFontSizeMultiplier,
  radius,
  sizes,
  spacing,
  typography,
} from './tokens';

/** What the field holds: it sets the keyboard, autofill and whether the text is hidden. */
export type TextFieldKind = 'email' | 'password' | 'newPassword' | 'code';

export type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  kind: TextFieldKind;
  /** Shown under the field in the error colour and read out at once. */
  error?: string | null | undefined;
  /** Help under the field. */
  hint?: string | undefined;
  editable?: boolean;
  onSubmitEditing?: () => void;
};

const KINDS = {
  email: {
    keyboardType: 'email-address',
    autoComplete: 'email',
    textContentType: 'emailAddress',
  },
  password: {
    keyboardType: 'default',
    autoComplete: 'current-password',
    textContentType: 'password',
  },
  newPassword: {
    keyboardType: 'default',
    autoComplete: 'new-password',
    textContentType: 'newPassword',
  },
  // Numbers only; iOS offers the code from Mail, and pasting "123 456" works (the caller cleans it).
  code: {
    keyboardType: 'number-pad',
    autoComplete: 'one-time-code',
    textContentType: 'oneTimeCode',
  },
} as const;

/**
 * A labelled text field (D105). Passwords have a Show/Hide button; the label is above the field,
 * so it stays readable at 200% text, and screen readers hear it with the field.
 */
export function TextField({
  label,
  value,
  onChangeText,
  kind,
  error,
  hint,
  editable = true,
  onSubmitEditing,
}: TextFieldProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const secret = kind === 'password' || kind === 'newPassword';
  const [shown, setShown] = useState(false);
  const k = KINDS[kind];
  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <View style={styles.row}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          accessibilityLabel={label}
          accessibilityHint={hint}
          keyboardType={k.keyboardType}
          autoComplete={k.autoComplete}
          textContentType={k.textContentType}
          secureTextEntry={secret && !shown}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          editable={editable}
          onSubmitEditing={onSubmitEditing}
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[
            styles.input,
            kind === 'code' && styles.code,
            {
              backgroundColor: colors.surface,
              borderColor: error ? colors.errorText : colors.edge,
              color: colors.text,
              fontFamily: fontFamilyFor(value || label, 400),
            },
          ]}
        />
        {secret ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(shown ? 'account.email.hidePassword' : 'account.email.showPassword')}
            onPress={() => setShown((s) => !s)}
            style={styles.toggle}
            hitSlop={spacing.xs}
          >
            <Text variant="label" color="primaryText">
              {t(shown ? 'account.email.hide' : 'account.email.show')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
      {error ? (
        <Text variant="caption" color="errorText" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.s },
  input: {
    flexGrow: 1,
    flexBasis: 160,
    minHeight: sizes.buttonMinHeight,
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  code: {
    letterSpacing: spacing.s,
    fontSize: typography.title.fontSize,
    lineHeight: typography.title.lineHeight,
  },
  toggle: {
    minHeight: sizes.touchTarget,
    minWidth: sizes.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.s,
  },
});
