import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { useTheme } from './theme';
import {
  fontFamily,
  maxFontSizeMultiplier,
  typography,
  type Colors,
  type TextVariant,
} from './tokens';

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  /** A colour token, or a value from `useTheme()` such as a course label colour. */
  color?: keyof Colors | { value: string };
  align?: 'left' | 'center' | 'right';
};

/** All text in the app. Titles are headings for screen readers; text grows up to 200%. */
export function Text({
  variant = 'body',
  color = 'text',
  align,
  style,
  accessibilityRole,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  const type = typography[variant];
  const resolved = typeof color === 'string' ? colors[color] : color.value;
  return (
    <RNText
      accessibilityRole={accessibilityRole ?? (variant === 'title' ? 'header' : undefined)}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        {
          fontFamily: fontFamily[type.weight],
          fontSize: type.fontSize,
          lineHeight: type.lineHeight,
          color: resolved,
          textAlign: align,
        },
        style,
      ]}
      {...rest}
    />
  );
}
