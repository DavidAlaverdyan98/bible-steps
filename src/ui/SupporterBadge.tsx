import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { heroColors, sizes, supporterBadgeColors as c } from './tokens';

export type SupporterBadgeSize = keyof typeof sizes.supporterBadge;

/** Ten round petals around the disc (docs/sketches/support/supporter-badge.svg). */
const PETALS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i * Math.PI) / 5;
  return {
    x: Math.round((32 + 22 * Math.cos(angle)) * 10) / 10,
    y: Math.round(22 * Math.sin(angle) * 10) / 10,
  };
});
/** Inline, the badge sits beside text, so it grows with the phone's text size, up to 200%. */
export function badgePx(size: SupporterBadgeSize, fontScale: number): number {
  const base = sizes.supporterBadge[size];
  return size === 'inline' ? Math.round(base * Math.min(Math.max(fontScale, 1), 2)) : base;
}

/** The shaded rim sits this far below the petals: the badge's depth. */
const DEPTH = 3.5;

function Flower({ fill, dy }: { fill: string; dy: number }) {
  return (
    <>
      {PETALS.map(({ x, y }) => (
        <Circle key={x * 100 + y} cx={x} cy={30 + dy + y} r={8} fill={fill} />
      ))}
      <Circle cx={32} cy={30 + dy} r={24} fill={fill} />
    </>
  );
}

/**
 * The supporter badge (D92): a gold flower with the lamp's flame. Readable from 18 px (inline,
 * next to a username, where it scales with the text size). Read aloud as "Supporter".
 */
export function SupporterBadge({ size = 'inline' }: { size?: SupporterBadgeSize }) {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const px = badgePx(size, fontScale);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('support.badge')}
      style={{ width: px, height: px }}
    >
      <Svg width={px} height={px} viewBox="0 0 64 64">
        <Flower fill={c.petalShade} dy={DEPTH} />
        <Flower fill={c.petal} dy={0} />
        <Circle cx={32} cy={30} r={20} fill={c.disc} />
        <Path
          d="M32 13 C35.1 23.2 42.5 28.4 42.5 35.4 A10.5 9.6 0 0 1 21.5 35.4 C21.5 28.4 28.9 23.2 32 13Z"
          fill={heroColors.flameOuter}
        />
        <Path
          d="M32 22 C34 28.9 38.7 32.4 38.7 37.2 A6.7 6.5 0 0 1 25.3 37.2 C25.3 32.4 30 28.9 32 22Z"
          fill={heroColors.flameMiddle}
        />
        <Path
          d="M32 31.6 C33.1 35.2 35.6 37.1 35.6 39.6 A3.6 3.5 0 0 1 28.4 39.6 C28.4 37.1 30.9 35.2 32 31.6Z"
          fill={heroColors.flameCore}
        />
      </Svg>
    </View>
  );
}
