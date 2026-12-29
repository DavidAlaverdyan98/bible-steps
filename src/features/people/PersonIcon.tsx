import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/ui/theme';
import { personIconColors, radius, sizes } from '@/ui/tokens';

import { PERSON_ART } from './personArt';

/** D96: a person's logo on its tile. Decorative: the person's name sits next to it. */
export function PersonIcon({ icon, size = sizes.courseTile }: { icon: string; size?: number }) {
  const { scheme } = useTheme();
  const tones = personIconColors[scheme];
  const art = PERSON_ART[icon] ?? [];
  return (
    <View
      testID={`person-icon-${icon}`}
      style={[styles.tile, { width: size, height: size, backgroundColor: tones.tile }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width={size * 0.75}
        height={size * 0.75}
        viewBox="0 0 48 48"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {art.map((shape, i) => (
          <Path
            key={i}
            d={shape.d}
            fill={shape.fill ? tones[shape.fill] : 'none'}
            stroke={shape.stroke ? tones[shape.stroke] : undefined}
            strokeWidth={shape.width}
          />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.m, alignItems: 'center', justifyContent: 'center' },
});
