import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { toLang } from '@/domain/languages.ts';
import { formatNumber } from '@/i18n/format';
import { Hero, type HeroMood } from '@/ui/hero/Hero';
import { Pressable3D } from '@/ui/Pressable3D';
import { ClayLamp } from '@/ui/StoneArtwork';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { radius, roadSizes, sizes, spacing } from '@/ui/tokens';

import { RoadSegment } from './RoadArtwork';
import type { RoadStop } from './roadGeometry';

export type LampState = 'done' | 'current' | 'unlocked' | 'locked';

export type RoadLampProps = {
  state: LampState;
  title: string;
  /** The lesson's level (1 when left out), so its tree keeps its place. */
  level?: number;
  number: number;
  last: boolean;
  width: number;
  height: number;
  stop: RoadStop;
  ahead: boolean;
  behind: boolean;
  visible: boolean;
  mood: HeroMood;
  onPress: () => void;
};

/**
 * Where a lamp sits in its row, centred on its stop: the current lamp is the bigger hero, and its
 * tap area grows with it. Its start button takes the free side of the row, a little away from it.
 */
export function lampPlace(stopX: number, width: number, current: boolean) {
  const lampWidth = current ? sizes.hero.roadCurrent : roadSizes.lamp;
  const left = stopX - lampWidth / 2;
  const actionSpace =
    stopX >= width / 2
      ? { right: width - left + spacing.xs, left: spacing.xs }
      : { left: left + lampWidth + spacing.xs, right: spacing.xs };
  return { left, lampWidth, actionSpace };
}

export function RoadLamp({
  state,
  title,
  level = 1,
  number,
  last,
  width,
  height,
  stop,
  ahead,
  behind,
  visible,
  mood,
  onPress,
}: RoadLampProps) {
  const { t, i18n } = useTranslation();
  const c = useRoadColors();
  const current = state === 'current';
  const done = state === 'done';
  const disabled = state === 'locked';
  const label = t(`path.${state}`, { number, title });
  const { left, lampWidth, actionSpace } = lampPlace(stop.x, width, current);
  return (
    <View style={[styles.row, { height, width, backgroundColor: c.sky }]}>
      <RoadSegment
        width={width}
        height={height}
        stop={stop}
        level={level}
        number={number}
        last={last}
        behind={behind}
        ahead={ahead}
        glow={current ? 'current' : done ? 'done' : 'none'}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={last ? `${label}, ${t('ui.stone.milestone')}` : label}
        disabled={disabled}
        accessibilityState={{ disabled }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.target,
          { left, width: lampWidth },
          pressed && styles.pressed,
        ]}
      >
        {current ? (
          <Hero mood={mood} size="roadCurrent" roadMotion={visible ? 'flame' : 'still'} />
        ) : (
          <ClayLamp lit={done} />
        )}
        {!current && !done && (
          <Text
            variant="caption"
            align="center"
            color={{ value: c.text }}
            style={[styles.number, { backgroundColor: c.sky }]}
          >
            {state === 'unlocked' && <Ionicons name="play" size={spacing.m} color={c.gold} />}
            {formatNumber(number, toLang(i18n.language))}
          </Text>
        )}
      </Pressable>
      {current && (
        <View style={[styles.action, actionSpace]} testID="road-start">
          <Pressable3D
            accessibilityRole="button"
            accessibilityLabel={t('path.start', { number })}
            onPress={onPress}
            faceColor={c.action}
            edgeColor={c.actionEdge}
            radius={radius.m}
            faceStyle={styles.face}
          >
            <Text color={{ value: c.onAction }} align="center" variant="label">
              {t('path.start', { number })}
            </Text>
          </Pressable3D>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { justifyContent: 'center', overflow: 'hidden' },
  target: {
    position: 'absolute',
    minHeight: roadSizes.lamp,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
  number: {
    marginTop: -spacing.s,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.m,
    overflow: 'hidden',
  },
  action: { position: 'absolute', maxWidth: '100%', alignItems: 'center' },
  face: {
    minHeight: sizes.touchTarget,
    minWidth: roadSizes.lamp + spacing.l,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.m,
    justifyContent: 'center',
  },
});
