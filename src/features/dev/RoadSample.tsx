import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/ui/theme';
import { courseColorId, maxFontSizeMultiplier, roadSizes, sizes } from '@/ui/tokens';
import { roadStops } from '../home/roadGeometry';
import { RoadLamp } from '../home/RoadLamp';
import { RoadLevel } from '../home/RoadLevel';
import { RoadTop } from '../home/RoadTop';

const states = ['done', 'current', 'unlocked', 'locked'] as const;

/** Static sample rows inside the gallery's own ScrollView. */
export function RoadSample() {
  const { t } = useTranslation();
  const { road, course } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState<number>(sizes.contentMaxWidth / 2);
  const height = Math.ceil(roadSizes.row * Math.max(1, Math.min(fontScale, maxFontSizeMultiplier)));
  const stops = roadStops(states.length, width, height);
  const level = {
    kind: 'level',
    key: 'demo',
    level: 1,
    next: 2,
    lit: 1,
    total: 4,
    waiting: false,
    complete: false,
    title: t('dev.sampleLevel'),
  } as const;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ backgroundColor: road.sky }}>
        <RoadTop
          course={{
            title: t('dev.sampleCourse'),
            color: course(courseColorId('simple-bible')).fill,
          }}
          streak={7}
          onSwitchCourse={() => {}}
        />
      </View>
      <RoadLevel row={level} />
      {states
        .map((state, index) => (
          <RoadLamp
            key={state}
            state={state}
            title={t('dev.sampleLesson')}
            number={index + 1}
            last={index === states.length - 1}
            width={width}
            height={height}
            stop={stops[index]!}
            ahead={index === 0}
            behind={index <= 1}
            visible={false}
            mood="idle"
            onPress={() => {}}
          />
        ))
        .reverse()}
      <RoadLevel row={{ ...level, lit: 4, complete: true, next: undefined }} />
      <RoadLevel row={{ ...level, level: 2, lit: 0, total: 0, waiting: true }} />
    </View>
  );
}
