import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { grade, type Response } from '@/domain/grading.ts';
import { displayOrder } from '@/domain/shuffle.ts';
import type { Exercise, FillGap, MatchPairs, OrderEvents } from '@/domain/types.ts';
import { moments } from '@/lib/moments';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { questionOf, rightAnswerText } from '../exercises/answers';
import { FillGapExercise } from '../exercises/FillGapExercise';
import { MatchPairsExercise } from '../exercises/MatchPairsExercise';
import { OrderEventsExercise } from '../exercises/OrderEventsExercise';
import { Section } from './GallerySections';

/* Match pairs, put in order and fill the gap with made-up samples (S25). Never Scripture. */

type Body = (props: {
  order: number[];
  checked: boolean;
  onAnswer: (response: Response | null) => void;
}) => React.JSX.Element;

/** One sample with its own Check; "Try again" starts it over with a new shuffle. */
function Sample({ name, exercise, body }: { name: string; exercise: Exercise; body: Body }) {
  const { t } = useTranslation();
  const [round, setRound] = useState(0);
  const [order, setOrder] = useState(() => displayOrder(exercise, Math.random));
  const [response, setResponse] = useState<Response | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  const labels = { true: t('lesson.true'), false: t('lesson.false'), fillGap: t('lesson.fillGap') };
  const Body = body;
  return (
    <Section name={name}>
      <Text variant="prompt">{questionOf(exercise, labels)}</Text>
      <Body key={round} order={order} checked={result !== null} onAnswer={setResponse} />
      {result !== null ? (
        <Text color={result ? 'successText' : 'errorText'}>
          {result
            ? t('dev.sampleRight')
            : t('dev.sampleWrong', { answer: rightAnswerText(exercise, labels) })}
        </Text>
      ) : null}
      <Button
        label={result === null ? t('common.check') : t('dev.sampleAgain')}
        disabled={result === null && response === null}
        onPress={() => {
          if (result !== null) {
            setResult(null);
            setResponse(null);
            setOrder(displayOrder(exercise, Math.random));
            setRound((r) => r + 1);
          } else if (response !== null) {
            const right = grade(exercise, response);
            if (right) moments.correct();
            else moments.wrong();
            setResult(right);
          }
        }}
        fullWidth
      />
    </Section>
  );
}

function FillGapBody({
  exercise,
  order,
  checked,
  onAnswer,
}: Parameters<Body>[0] & { exercise: FillGap }) {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <FillGapExercise
      exercise={exercise}
      order={order}
      selected={selected}
      checked={checked}
      onSelect={(index) => {
        moments.select();
        setSelected(index);
        onAnswer({ type: 'fill_gap', choice: index });
      }}
    />
  );
}

export function ExerciseSamples() {
  const { t } = useTranslation();
  const base = { explain: '' };
  const pairs: MatchPairs = {
    ...base,
    id: 'dev-pairs',
    type: 'match_pairs',
    prompt: t('dev.samplePairsPrompt'),
    pairs: [
      { left: t('dev.samplePairs1'), right: t('dev.samplePairs2') },
      { left: t('dev.samplePairs3'), right: t('dev.samplePairs4') },
      { left: t('dev.samplePairs5'), right: t('dev.samplePairs6') },
    ],
  };
  const events: OrderEvents = {
    ...base,
    id: 'dev-order',
    type: 'order_events',
    prompt: t('dev.sampleOrderPrompt'),
    items: [t('dev.sampleOrder1'), t('dev.sampleOrder2'), t('dev.sampleOrder3')],
  };
  const gap: FillGap = {
    ...base,
    id: 'dev-gap',
    type: 'fill_gap',
    text: t('dev.sampleGap'),
    options: [t('dev.sampleGapOptions1'), t('dev.sampleGapOptions2'), t('dev.sampleGapOptions3')],
    answer: 0,
  };
  return (
    <View style={styles.list}>
      <Sample
        key={`pairs-${pairs.prompt}`}
        name="MatchPairsExercise"
        exercise={pairs}
        body={(p) => (
          <MatchPairsExercise
            {...p}
            exercise={pairs}
            onSelect={() => moments.select()}
            onMismatch={() => moments.mismatch()}
          />
        )}
      />
      <Sample
        key={`order-${events.prompt}`}
        name="OrderEventsExercise"
        exercise={events}
        body={(p) => (
          <OrderEventsExercise {...p} exercise={events} onSelect={() => moments.select()} />
        )}
      />
      <Sample
        key={`gap-${gap.text}`}
        name="FillGapExercise"
        exercise={gap}
        body={(p) => <FillGapBody {...p} exercise={gap} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.l } });
