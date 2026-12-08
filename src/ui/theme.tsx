import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import {
  colors,
  courseColors,
  type ColorScheme,
  type Colors,
  type CourseColor,
  type CourseColorId,
} from './tokens';

export type Theme = {
  scheme: ColorScheme;
  colors: Colors;
  course: (id: CourseColorId) => CourseColor;
};

const OverrideContext = createContext<ColorScheme | null>(null);

/** Forces a theme for its children (the component gallery shows both themes side by side). */
export function ThemeOverride({ scheme, children }: { scheme: ColorScheme; children: ReactNode }) {
  return <OverrideContext.Provider value={scheme}>{children}</OverrideContext.Provider>;
}

/** The current theme: follows the phone's light or dark setting unless overridden. */
export function useTheme(): Theme {
  const override = useContext(OverrideContext);
  const system = useColorScheme();
  const scheme: ColorScheme = override ?? (system === 'dark' ? 'dark' : 'light');
  return useMemo(
    () => ({
      scheme,
      colors: colors[scheme],
      course: (id: CourseColorId) => courseColors[scheme][id],
    }),
    [scheme],
  );
}
