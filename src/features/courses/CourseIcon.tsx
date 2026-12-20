import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/ui/theme';
import { colors, courseColors, radius, sizes, type CourseColorId } from '@/ui/tokens';

/** Decorative artwork. The adjacent heading names the course. */
export function CourseIcon({ id }: { id: CourseColorId }) {
  const { course, scheme } = useTheme();
  const ink = courseColors.light[id].edge;
  const accent = course(id).fill;
  const paper = colors.light.surface;
  return (
    <View
      style={styles.tile}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: scheme === 'dark' ? paper : accent,
            opacity: scheme === 'dark' ? 0.06 : 0.09,
          },
        ]}
      />
      <Svg
        width={sizes.touchTarget}
        height={sizes.touchTarget}
        viewBox="0 0 48 48"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {id === 'simple-bible' ? (
          <>
            <Path
              d="M24 14Q14 9 4 14V37Q14 32 24 38Q34 32 44 37V14Q34 9 24 14ZM24 14V38"
              fill={paper}
              stroke={ink}
              strokeWidth={2.5}
            />
            <Path d="M24 14Q16 13 16 6Q23 6 24 14Q24 5 32 4Q32 12 24 14" fill={accent} />
          </>
        ) : id === 'deeper-bible' ? (
          <>
            <Rect x={8} y={9} width={27} height={29} fill={paper} />
            <Path d="M14 17H29M14 23H25" stroke={accent} strokeWidth={2.5} />
            <Path d="M8 9V38M35 9V38" stroke={accent} strokeWidth={6} />
            <Path d="M37 36L43 42" stroke={ink} strokeWidth={4} />
            <Circle
              cx={32}
              cy={31}
              r={7.5}
              fill={colors.light.primarySoft}
              stroke={ink}
              strokeWidth={3}
            />
          </>
        ) : (
          <>
            <Path
              d="M24 4L40 11V23Q40 35 24 44Q8 35 8 23V11Z"
              fill={paper}
              stroke={ink}
              strokeWidth={2.5}
            />
            <Path
              d="M19 19C19 11 30 11 30 18C30 22 24 22 24 27"
              fill="none"
              stroke={ink}
              strokeWidth={3}
            />
            <Circle cx={24} cy={33} r={2} fill={ink} />
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: sizes.courseTile,
    height: sizes.courseTile,
    borderRadius: radius.m,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
