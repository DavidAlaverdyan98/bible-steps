import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler } from 'react-native';

import type { LessonEntry } from '@/content/loader';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';

import { ExerciseView } from './ExerciseView';
import { LeaveSheet } from './LeaveSheet';
import { LessonComplete } from './LessonComplete';
import { LessonIntro } from './LessonIntro';
import { useLessonPlayer, type PlayerOptions } from './useLessonPlayer';

export type LessonPlayerProps = PlayerOptions & {
  entry: LessonEntry;
  onExit: () => void;
  /** Continue on the Complete screen; leaving like any other exit when not given. */
  onFinished?: () => void;
};

/** Intro → exercises with feedback → Complete. × and Android back ask before leaving a lesson. */
export function LessonPlayer({ entry, onExit, onFinished, random, moments }: LessonPlayerProps) {
  const player = useLessonPlayer(entry, { random, moments });
  const [leaving, setLeaving] = useState(false);
  const { stage } = player;
  const inLesson = stage.name === 'exercise';

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (inLesson) setLeaving(true);
      else onExit();
      return true;
    });
    return () => subscription.remove();
  }, [inLesson, onExit]);

  switch (stage.name) {
    case 'intro':
      return <LessonIntro entry={entry} onStart={player.start} onClose={onExit} />;
    case 'exercise':
      return (
        <>
          <ExerciseView
            key={stage.session.answered - (stage.checked ? 1 : 0)}
            stage={stage}
            progress={player.progress ?? { done: 0, total: 1 }}
            onSelect={player.select}
            onMismatch={player.mismatch}
            onCheck={player.check}
            onContinue={player.proceed}
            onClose={() => setLeaving(true)}
          />
          <LeaveSheet visible={leaving} onLeave={onExit} onStay={() => setLeaving(false)} />
        </>
      );
    case 'complete':
      return (
        <LessonComplete
          result={stage.result}
          moment={stage.moment}
          reflection={entry.lesson.reflection}
          onContinue={onFinished ?? onExit}
        />
      );
    case 'failed':
      return <LessonUnavailable onHome={onExit} />;
  }
}

/** The lesson can't be found or played: a message and the way back (S06 error state). */
export function LessonUnavailable({ onHome }: { onHome: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <EmptyState
        line={t('lesson.notFound')}
        mood="thinking"
        action={{ label: t('lesson.backHome'), onPress: onHome }}
      />
    </Screen>
  );
}
