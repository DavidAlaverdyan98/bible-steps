import { StyleSheet } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from './theme';

/** Keep the centre clear so the symbol always sits on the solid, contrast-tested fill. */
export function StoneShine({ edge }: { edge: string }) {
  const { colors } = useTheme();
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 72 72"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={false}
    >
      <Path d="M2 43Q36 83 70 43A35 35 0 0 1 2 43Z" fill={edge} opacity={0.45} />
      <Path d="M9 24A30 30 0 0 1 63 24Q36 11 9 24Z" fill={colors.shine} opacity={0.55} />
      <Path
        d="M14 18Q21 9 33 8"
        fill="none"
        stroke={colors.shine}
        strokeWidth={5}
        strokeLinecap="round"
      />
      <Circle cx={41} cy={8.5} r={2.5} fill={colors.shine} />
    </Svg>
  );
}

export function StoneLock({ size }: { size: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" accessible={false}>
      <Path
        d="M10 17V12A8 8 0 0 1 26 12V17"
        stroke={colors.textMuted}
        strokeWidth={4.5}
        fill="none"
      />
      <Rect x={4} y={14} width={28} height={20} rx={7} fill={colors.textMuted} />
      <Path
        d="M9 20Q9 18 12 18H16"
        stroke={colors.shine}
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx={18} cy={23} r={3.5} fill={colors.locked} />
      <Path d="M18 23V28" stroke={colors.locked} strokeWidth={4} strokeLinecap="round" />
    </Svg>
  );
}
