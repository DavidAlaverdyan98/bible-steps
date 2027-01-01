import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import type { Response } from '@/domain/grading.ts';
import type { MatchPairs } from '@/domain/types.ts';
import { Tile, type TileState } from '@/ui/Tile';
import { motion, spacing } from '@/ui/tokens';

import type { MarkAnswer } from './markAnswer';
import { clearWrong, matchResponse, pickLeft, pickRight, startMatch } from './matchPairs';

export type MatchPairsExerciseProps = {
  exercise: MatchPairs;
  /** Right-column file indices in the order shown (D33). */
  order: number[];
  checked: boolean;
  /** The answer once every pair is matched, otherwise null. */
  onAnswer: (response: Response | null) => void;
  onSelect: (cue?: 'match') => void;
  /** A wrong pair was tried (a gentle haptic, D36). */
  onMismatch: () => void;
  /** S08: the pairs stay in view after Check. */
  markAnswer?: MarkAnswer;
};

/** Match pairs (S07): tap a left item, then its partner on the right. */
export function MatchPairsExercise({
  exercise,
  order,
  checked,
  onAnswer,
  onSelect,
  onMismatch,
  markAnswer,
}: MatchPairsExerciseProps) {
  const { t } = useTranslation();
  const [state, setState] = useState(() => startMatch(exercise.pairs.length));
  const total = exercise.pairs.length;

  // A wrong pair shows briefly, then clears.
  useEffect(() => {
    if (state.wrong === null) return;
    const timer = setTimeout(() => setState(clearWrong), motion.mismatchShow);
    return () => clearTimeout(timer);
  }, [state.wrong]);

  // After Check, each left item shows whether its first try was right (D26).
  const firstTryRight = (i: number) => state.firstTry[i] === i;
  const leftState = (i: number): TileState => {
    if (checked) return firstTryRight(i) ? 'correct' : 'wrong';
    if (state.matched[i]) return 'locked';
    if (state.wrong?.left === i) return 'wrong';
    return state.left === i ? 'selected' : 'idle';
  };
  const rightState = (r: number): TileState => {
    if (state.matched[r]) return 'locked';
    return state.wrong?.right === r ? 'wrong' : 'idle';
  };

  const onRight = (r: number) => {
    const { state: next, outcome } = pickRight(state, r);
    if (outcome === 'ignored') return;
    setState(next);
    if (outcome === 'wrong') {
      onMismatch();
      AccessibilityInfo.announceForAccessibility(t('lesson.notAPair'));
    } else {
      onSelect('match');
    }
    onAnswer(matchResponse(next));
  };

  return (
    <View style={styles.columns} collapsable={false} ref={markAnswer?.('pairs')}>
      <View accessibilityLabel={t('lesson.items')} style={styles.column}>
        {exercise.pairs.map((pair, i) => (
          <Tile
            key={i}
            text={pair.left}
            label={
              checked && !firstTryRight(i)
                ? `${t('lesson.matchedWith', { text: pair.left, partner: pair.right })}, ${t('lesson.firstTryWrong')}`
                : state.matched[i]
                  ? t('lesson.matchedWith', { text: pair.left, partner: pair.right })
                  : t('lesson.item', { text: pair.left, position: i + 1, total })
            }
            hint={t('lesson.pickPartner')}
            state={leftState(i)}
            disabled={checked}
            onPress={() => {
              const next = pickLeft(state, i);
              if (next === state) return;
              setState(next);
              onSelect();
            }}
          />
        ))}
      </View>
      <View accessibilityLabel={t('lesson.partners')} style={styles.column}>
        {order.map((r, position) => {
          const text = exercise.pairs[r]?.right ?? '';
          return (
            <Tile
              key={r}
              text={text}
              label={
                state.matched[r]
                  ? t('lesson.matched', { text })
                  : t('lesson.item', { text, position: position + 1, total })
              }
              hint={t('lesson.choosePartner')}
              state={rightState(r)}
              disabled={checked}
              onPress={() => onRight(r)}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: spacing.m },
  column: { flex: 1, gap: spacing.m },
});
