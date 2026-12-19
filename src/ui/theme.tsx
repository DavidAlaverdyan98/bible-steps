import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import {
  colors,
  courseColors,
  roadColors,
  type ColorScheme,
  type Colors,
  type CourseColor,
  type CourseColorId,
  type RoadColors,
} from './tokens';

export type Theme = {
  scheme: ColorScheme;
  colors: Colors;
  course: (id: CourseColorId) => CourseColor;
  /** S05, D85: the road scene: day in light mode, night in dark mode. */
  road: RoadColors;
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
      road: roadColors[scheme],
    }),
    [scheme],
  );
}

/** S05, D85: the road scene's colours for the current theme. */
export function useRoadColors(): RoadColors {
  return useTheme().road;
}
