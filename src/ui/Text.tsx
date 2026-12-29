import type { ReactNode } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { hasCyrillic, scriptRuns } from './scriptRuns';
import { useTheme } from './theme';
import {
  cyrillicFontFamily,
  fontFamily,
  maxFontSizeMultiplier,
  typography,
  type Colors,
  type FontWeight,
  type TextVariant,
} from './tokens';

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  /** A colour token, or a value from `useTheme()` such as a course label colour. */
  color?: keyof Colors | { value: string };
  align?: 'left' | 'center' | 'right';
  /** A heavier or lighter weight than the variant's (e.g. the selected tab). */
  weight?: FontWeight;
};

/** The children as one string when they are only text and numbers; null otherwise. */
function plainText(children: ReactNode): string | null {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) {
    const parts = children.map((c: ReactNode) => plainText(c));
    return parts.every((p) => p !== null) ? parts.join('') : null;
  }
  return null;
}

/**
 * All text in the app. Titles are headings for screen readers; text grows up to 200%. The font
 * follows the letters (D28, D99): Cyrillic in Noto Sans, everything else in Noto Sans Armenian,
 * so «Հայերեն» and «Русский» both look right whatever the app language.
 */
export function Text({
  variant = 'body',
  color = 'text',
  align,
  weight,
  style,
  accessibilityRole,
  children,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  const type = typography[variant];
  const resolved = typeof color === 'string' ? colors[color] : color.value;
  const w = weight ?? type.weight;
  const text = plainText(children);
  const runs = text !== null && hasCyrillic(text) ? scriptRuns(text) : null;
  const onlyCyrillic = runs !== null && runs.every((r) => r.script === 'cyrillic');
  return (
    <RNText
      accessibilityRole={accessibilityRole ?? (variant === 'title' ? 'header' : undefined)}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        {
          fontFamily: onlyCyrillic ? cyrillicFontFamily[w] : fontFamily[w],
          fontSize: type.fontSize,
          lineHeight: type.lineHeight,
          color: resolved,
          textAlign: align,
        },
        style,
      ]}
      {...rest}
    >
      {runs && !onlyCyrillic
        ? runs.map((run, i) =>
            run.script === 'cyrillic' ? (
              <RNText key={i} style={{ fontFamily: cyrillicFontFamily[w] }}>
                {run.text}
              </RNText>
            ) : (
              run.text
            ),
          )
        : children}
    </RNText>
  );
}
