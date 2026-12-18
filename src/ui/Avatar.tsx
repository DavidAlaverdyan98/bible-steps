import { View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import type { AvatarId } from '@/domain/avatars.ts';

import { avatarBackground, AvatarSymbol } from './AvatarSymbol';
import { avatarColors, sizes } from './tokens';

export type AvatarSize = keyof typeof sizes.avatar;

export type AvatarProps = {
  id: AvatarId;
  size?: AvatarSize;
  /** Accessible label for standalone avatars; omit when wrapped inside a labelled control. */
  accessibilityLabel?: string;
};

/** D83: the same preset is used in the picker, friends list and challenges. */
export function Avatar({ id, size = 'm', accessibilityLabel }: AvatarProps) {
  const px = sizes.avatar[size];
  return (
    <View
      accessible={accessibilityLabel !== undefined}
      accessibilityRole={accessibilityLabel !== undefined ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={{ width: px, height: px }}
    >
      <Svg width={px} height={px} viewBox="0 0 64 64">
        <Circle cx={32} cy={32} r={32} fill={avatarBackground[id]} />
        <Circle
          cx={32}
          cy={32}
          r={29}
          stroke={avatarColors.white}
          strokeOpacity={0.23}
          strokeWidth={2}
          fill="none"
        />
        <G strokeLinecap="round" strokeLinejoin="round">
          <AvatarSymbol id={id} />
        </G>
      </Svg>
    </View>
  );
}
