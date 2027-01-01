import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { LampStyleProvider, useLampStyle } from './hero/LampStyleContext';
import type { LampStyleId } from './hero/lampStyles';
import { useScreenInView } from './hero/useHeroActive';
import { ThemeOverride, useTheme } from './theme';
import { motion, type ColorScheme } from './tokens';

/** The theme and the lamp (D92) where the sheet was opened: it is drawn above, outside them. */
type Entry = {
  id: string;
  scheme: ColorScheme;
  lamp: LampStyleId;
  /** S08: touches outside the panel reach the screen below (it can still be scrolled). */
  passThrough: boolean;
  render: (closing: boolean) => ReactNode;
};
type State = { entry: Entry; closing: boolean } | null;
const Covered = createContext(false);

/** A screen panel yields focus to a prompt above it (S17 over S09). */
export function useSheetCovered() {
  return useContext(Covered);
}

const Host = createContext<Dispatch<SetStateAction<State>> | null>(null);

/** Keep the last panel above the navigator while it slides out. The next screen owns input
 * immediately, even when Continue unmounts the entire exercise that opened the panel. */
export function SheetHost({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(null);
  const reduced = useReducedMotion();
  const active = !!state && !state.closing;
  useLayoutEffect(() => {
    if (!state?.closing) return;
    const timer = setTimeout(
      () => setState((current) => (current === state ? null : current)),
      motion.sheetClose,
    );
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <Host.Provider value={setState}>
      <View
        style={styles.fill}
        accessibilityElementsHidden={active}
        importantForAccessibility={active ? 'no-hide-descendants' : 'auto'}
      >
        <Covered.Provider value={active}>{children}</Covered.Provider>
      </View>
      {state && (active || !reduced) && (
        <View
          key={state.entry.id}
          style={StyleSheet.absoluteFill}
          pointerEvents={active ? (state.entry.passThrough ? 'box-none' : 'auto') : 'none'}
          accessibilityViewIsModal={active}
          accessibilityElementsHidden={!active}
          importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
        >
          <ThemeOverride scheme={state.entry.scheme}>
            <LampStyleProvider lamp={state.entry.lamp}>
              {state.entry.render(state.closing)}
            </LampStyleProvider>
          </ThemeOverride>
        </View>
      )}
    </Host.Provider>
  );
}

export function SheetLayer({
  visible,
  render,
  passThrough = false,
}: {
  visible: boolean;
  render: Entry['render'];
  passThrough?: boolean;
}) {
  const host = useContext(Host);
  const focused = useScreenInView();
  const id = useId();
  const { scheme } = useTheme();
  const lamp = useLampStyle();
  useLayoutEffect(() => {
    if (!focused || !visible || !host) return;
    host({ entry: { id, scheme, lamp, passThrough, render }, closing: false });
    return () => host((state) => (state?.entry.id === id ? { ...state, closing: true } : state));
  }, [focused, visible, host, id, scheme, lamp, passThrough, render]);
  return visible && !host ? render(false) : null;
}
const styles = StyleSheet.create({ fill: { flex: 1 } });
