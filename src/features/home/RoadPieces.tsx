import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Rect } from 'react-native-svg';

import { useTheme } from '@/ui/theme';
import { roadSizes as size, spacing } from '@/ui/tokens';
import { landColor, landOf } from './RoadArtwork';
import { roadWidth } from './roadGeometry';
import { Fade, Track } from './RoadTrack';

/**
 * Below the first lamp of the course: the road runs on a little and ends round, the near ground
 * melts into the sky, and there is room above the tab bar.
 */
export function RoadStart({ width, height, lit }: { width: number; height: number; lit: boolean }) {
  const { scheme, road: c } = useTheme();
  const x = width / 2;
  const end = height - spacing.xl - roadWidth.edge / 2;
  return (
    <Svg testID="road-start" width={width} height={height} pointerEvents="none" accessible={false}>
      {scheme === 'light' && (
        <>
          <Defs>
            <Fade id="ground" color={landColor(c, landOf(1))} y1={0} y2={end} />
          </Defs>
          <Rect width={width} height={height} fill="url(#ground)" />
        </>
      )}
      <Track c={c} d={`M ${x} 0 V ${end}`} lit={lit} cap="round" />
    </Svg>
  );
}

/**
 * Behind a level card: the road runs on through the card's row, and by day the ground of the lamp
 * above melts into the sky. Views, not SVG: the row's height is only known after layout.
 */
export function RoadStrip({ lit, ground, top }: { lit: boolean; ground: boolean; top: number }) {
  const { scheme, road: c } = useTheme();
  return (
    <>
      {ground && scheme === 'light' && (
        <Svg
          style={styles.across}
          width="100%"
          height={size.row}
          pointerEvents="none"
          accessible={false}
        >
          <Defs>
            <Fade id="ground" color={landColor(c, landOf(1))} y1={0} y2={size.row} />
          </Defs>
          <Rect width="100%" height={size.row} fill="url(#ground)" />
        </Svg>
      )}
      <Strip
        testID="road-strip-edge"
        top={top}
        width={roadWidth.edge}
        color={lit ? c.sandEdge : c.trailEdge}
      />
      <Strip
        testID="road-strip-fill"
        top={top}
        width={roadWidth.fill}
        color={lit ? c.sand : c.trail}
      />
    </>
  );
}

function Strip({
  testID,
  top,
  width,
  color,
}: {
  testID: string;
  top: number;
  width: number;
  color: string;
}) {
  return (
    <View
      testID={testID}
      pointerEvents="none"
      style={[styles.strip, { top, width, marginLeft: -width / 2, backgroundColor: color }]}
    />
  );
}

const styles = StyleSheet.create({
  strip: { position: 'absolute', bottom: 0, left: '50%' },
  across: { position: 'absolute', top: 0, left: 0, right: 0 },
});

/** Under the header: the road fades into the sky instead of being cut by a hard line. */
export function SkyFade({ height }: { height: number }) {
  const { road: c } = useTheme();
  return (
    <Svg
      testID="sky-fade"
      style={styles.across}
      width="100%"
      height={height}
      pointerEvents="none"
      accessible={false}
    >
      <Defs>
        <Fade id="sky" color={c.sky} y1={0} y2={height} />
      </Defs>
      <Rect width="100%" height={height} fill="url(#sky)" />
    </Svg>
  );
}
