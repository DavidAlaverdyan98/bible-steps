import type { ReactNode } from 'react';
import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Polygon, Rect } from 'react-native-svg';

import type { AvatarId } from '@/domain/avatars.ts';

import { useTheme } from './theme';
import { courseColors, sizes, type Colors, type CourseColorId } from './tokens';

export type AvatarSize = keyof typeof sizes.avatar;

export type AvatarProps = {
  id: AvatarId;
  size?: AvatarSize;
  /** Accessible label for standalone avatars; omit when wrapped inside a labelled control. */
  accessibilityLabel?: string;
};

type Palette = {
  c: Colors;
  course: Record<CourseColorId, { fill: string; edge: string; label: string }>;
};

function renderArtwork(id: AvatarId, { c, course }: Palette): ReactNode {
  const sb = course['simple-bible'];
  const db = course['deeper-bible'];
  const ap = course.apologetics;

  switch (id) {
    case 'sunrise':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.primarySoft} />
          <Circle cx={32} cy={38} r={16} fill={c.gold} />
          <Rect x={0} y={40} width={64} height={12} fill={c.primary} />
          <Rect x={0} y={50} width={64} height={14} fill={c.primaryEdge} />
        </>
      );
    case 'hills':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.successSoft} />
          <Circle cx={44} cy={18} r={7} fill={c.gold} />
          <Circle cx={20} cy={56} r={26} fill={sb.fill} />
          <Circle cx={48} cy={58} r={24} fill={sb.edge} />
        </>
      );
    case 'waves':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.primary} />
          <Path
            d="M-4 24 Q12 14 28 24 T68 24 L68 68 L-4 68 Z"
            fill={c.primaryEdge}
          />
          <Path
            d="M-4 38 Q12 28 28 38 T68 38 L68 68 L-4 68 Z"
            fill={c.primarySoft}
          />
          <Path
            d="M-4 50 Q12 42 28 50 T68 50 L68 68 L-4 68 Z"
            fill={c.primary}
          />
        </>
      );
    case 'star':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={db.fill} />
          <Polygon
            points="32,10 38,24 54,26 42,36 46,52 32,44 18,52 22,36 10,26 26,24"
            fill={c.gold}
          />
          <Circle cx={32} cy={33} r={5} fill={c.streak} />
        </>
      );
    case 'leaf':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.successSoft} />
          <Path d="M16 48 C16 24 32 14 50 14 C50 34 38 48 16 48 Z" fill={sb.fill} />
          <Path
            d="M16 48 L46 18"
            stroke={sb.edge}
            strokeWidth={3.5}
            strokeLinecap="round"
          />
        </>
      );
    case 'compass':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.primarySoft} />
          <Circle cx={32} cy={32} r={22} fill={c.surface} stroke={c.primaryEdge} strokeWidth={4} />
          <Polygon points="32,14 39,32 32,32 25,32" fill={c.streak} />
          <Polygon points="32,50 39,32 32,32 25,32" fill={c.primary} />
          <Circle cx={32} cy={32} r={3.5} fill={c.gold} />
        </>
      );
    case 'arch':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.errorSoft} />
          <Circle cx={32} cy={52} r={30} fill={c.streak} />
          <Circle cx={32} cy={52} r={22} fill={c.gold} />
          <Circle cx={32} cy={52} r={14} fill={c.primary} />
          <Circle cx={32} cy={52} r={7} fill={c.errorSoft} />
        </>
      );
    case 'diamond':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={ap.fill} />
          <Polygon points="32,10 54,32 32,54 10,32" fill={c.primarySoft} />
          <Polygon points="32,18 46,32 32,46 18,32" fill={ap.edge} />
          <Circle cx={32} cy={32} r={6} fill={c.gold} />
        </>
      );
    case 'rings':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.gold} />
          <Circle cx={32} cy={32} r={23} fill={c.streak} />
          <Circle cx={32} cy={32} r={15} fill={c.primary} />
          <Circle cx={32} cy={32} r={7} fill={c.onPrimary} />
        </>
      );
    case 'stripes':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={sb.fill} />
          <Polygon points="-8,46 46,-8 58,4 4,58" fill={c.gold} />
          <Polygon points="8,62 62,8 74,20 20,74" fill={sb.edge} />
          <Polygon points="-12,24 24,-12 34,-2 -2,34" fill={c.primarySoft} />
        </>
      );
    case 'mosaic':
      return (
        <>
          <Rect x={0} y={0} width={32} height={32} fill={c.primary} />
          <Rect x={32} y={0} width={32} height={32} fill={c.gold} />
          <Rect x={0} y={32} width={32} height={32} fill={sb.fill} />
          <Rect x={32} y={32} width={32} height={32} fill={c.streak} />
          <Circle cx={32} cy={32} r={10} fill={c.surface} />
        </>
      );
    case 'petals':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.errorSoft} />
          <Circle cx={32} cy={18} r={11} fill={ap.fill} />
          <Circle cx={32} cy={46} r={11} fill={ap.fill} />
          <Circle cx={18} cy={32} r={11} fill={c.error} />
          <Circle cx={46} cy={32} r={11} fill={c.error} />
          <Circle cx={32} cy={32} r={8} fill={c.gold} />
        </>
      );
    case 'horizon':
      return (
        <>
          <Rect x={0} y={0} width={64} height={32} fill={db.fill} />
          <Rect x={0} y={24} width={64} height={16} fill={c.streak} />
          <Circle cx={32} cy={34} r={11} fill={c.gold} />
          <Rect x={0} y={38} width={64} height={26} fill={db.edge} />
        </>
      );
    case 'prism':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.surfaceAlt} />
          <Polygon points="12,50 32,12 52,50" fill={c.primary} />
          <Polygon points="22,50 38,22 54,50" fill={sb.fill} />
          <Polygon points="30,50 42,30 54,50" fill={c.gold} />
        </>
      );
    case 'moon':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={db.edge} />
          <Circle cx={30} cy={32} r={16} fill={c.gold} />
          <Circle cx={38} cy={28} r={13} fill={db.edge} />
          <Circle cx={46} cy={18} r={3} fill={c.primarySoft} />
          <Circle cx={48} cy={44} r={2.5} fill={c.primarySoft} />
        </>
      );
    case 'clouds':
      return (
        <>
          <Rect x={0} y={0} width={64} height={64} fill={c.primary} />
          <Circle cx={44} cy={22} r={9} fill={c.gold} />
          <Circle cx={22} cy={40} r={12} fill={c.onPrimary} />
          <Circle cx={36} cy={36} r={14} fill={c.onPrimary} />
          <Circle cx={48} cy={42} r={10} fill={c.onPrimary} />
          <Rect x={14} y={40} width={38} height={12} fill={c.onPrimary} />
        </>
      );
  }
}

/**
 * R26, Task 4.1: one of 16 preset geometric/nature avatars drawn in code from design tokens.
 * No faces of saints, no sacred imagery.
 */
export function Avatar({ id, size = 'm', accessibilityLabel }: AvatarProps) {
  const { scheme, colors } = useTheme();
  const clipId = useId();
  const px = sizes.avatar[size];
  return (
    <View
      accessible={accessibilityLabel !== undefined}
      accessibilityRole={accessibilityLabel !== undefined ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={{ width: px, height: px }}
    >
      <Svg width={px} height={px} viewBox="0 0 64 64">
        <Defs>
          <ClipPath id={clipId}>
            <Circle cx={32} cy={32} r={31} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${clipId})`}>
          {renderArtwork(id, { c: colors, course: courseColors[scheme] })}
        </G>
        <Circle cx={32} cy={32} r={31} fill="none" stroke={colors.border} strokeWidth={2} />
      </Svg>
    </View>
  );
}
