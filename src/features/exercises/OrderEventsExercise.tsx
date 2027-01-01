import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Response } from '@/domain/grading.ts';
import type { OrderEvents } from '@/domain/types.ts';
import { Text } from '@/ui/Text';
import { Tile } from '@/ui/Tile';
import { spacing } from '@/ui/tokens';

import type { MarkAnswer } from './markAnswer';
import { orderResponse, place, placedState, takeBack } from './orderEvents';

export type OrderEventsExerciseProps = {
  exercise: OrderEvents;
  /** File indices in the order shown, never already right (D33). */
  order: number[];
  checked: boolean;
  /** The answer once every item is placed, otherwise null. */
  onAnswer: (response: Response | null) => void;
  onSelect: (cue?: 'place') => void;
  /** S08: the order built stays in view after Check. */
  markAnswer?: MarkAnswer;
};

/** Put events in order (S07): tap items to build the sequence; tap a placed one to take it back. */
export function OrderEventsExercise({
  exercise,
  order,
  checked,
  onAnswer,
  onSelect,
  markAnswer,
}: OrderEventsExerciseProps) {
  const { t } = useTranslation();
  const [placed, setPlaced] = useState<readonly number[]>([]);
  const count = exercise.items.length;
  const update = (next: readonly number[]) => {
    setPlaced(next);
    onSelect(next.length > placed.length ? 'place' : undefined);
    onAnswer(orderResponse(next, count));
  };
  const bank = order.filter((i) => !placed.includes(i));

  return (
    <View style={styles.body}>
      <View
        accessibilityLabel={t('lesson.yourOrder')}
        style={styles.list}
        collapsable={false}
        ref={markAnswer?.('order')}
      >
        <Text variant="label" color="textMuted" accessibilityRole="header">
          {t('lesson.yourOrder')}
        </Text>
        {placed.length === 0 ? <Text color="textMuted">{t('lesson.orderEmpty')}</Text> : null}
        {placed.map((item, position) => {
          const text = exercise.items[item] ?? '';
          const state = placedState(item, position, checked);
          const name = t('lesson.placed', { position: position + 1, text });
          const status =
            state === 'correct'
              ? t('lesson.rightPlace')
              : state === 'wrong'
                ? t('lesson.wrongPlace')
                : null;
          return (
            <Tile
              key={item}
              text={name}
              label={status ? `${name}, ${status}` : name}
              hint={checked ? undefined : t('lesson.takeBackHint')}
              state={state}
              disabled={checked}
              onPress={() => update(takeBack(placed, item))}
            />
          );
        })}
      </View>
      {bank.length > 0 ? (
        <View accessibilityLabel={t('lesson.toPlace')} style={styles.list}>
          <Text variant="label" color="textMuted" accessibilityRole="header">
            {t('lesson.toPlace')}
          </Text>
          {bank.map((item, position) => {
            const text = exercise.items[item] ?? '';
            return (
              <Tile
                key={item}
                text={text}
                label={t('lesson.item', { text, position: position + 1, total: bank.length })}
                hint={t('lesson.placeHint')}
                state="idle"
                disabled={checked}
                onPress={() => update(place(placed, item))}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.l },
  list: { gap: spacing.m },
});
