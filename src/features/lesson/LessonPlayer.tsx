import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BackHandler } from 'react-native';

import { getCourse, type LessonEntry } from '@/content/loader';
import { PEOPLE_COURSE_ID } from '@/domain/config.ts';
import { speed } from '@/lib/speed';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';
import { courseColorId } from '@/ui/tokens';

import { CourseComplete } from '../milestones/CourseComplete';
import { LevelComplete } from '../milestones/LevelComplete';
import { PersonComplete } from '../milestones/PersonComplete';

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
  /** D98: after a person's story, open another person (from "Read next"); else Continue. */
  onOpenPerson?: (personId: string) => void;
};

/**
 * The course's title in the lesson's language, for S16. D98: Bible Heroes takes its name from the
 * app's strings, so a new people import (course.json) can't change it.
 */
function courseTitle(courseId: string, lang: LessonEntry['lesson']['lang'], t: TFunction): string {
  if (courseId === PEOPLE_COURSE_ID) return t('people.title', { lng: lang });
  return getCourse(courseId)?.title[lang] ?? '';
}

/**
 * Intro → exercises with feedback → Complete → (S16 when a level or the course was just completed;
 * D98: a person's story in People of the Bible).
 * × and Android back ask before leaving a lesson.
 */
export function LessonPlayer({
  entry,
  onExit,
  onFinished,
  onOpenPerson,
  random,
  moments,
  testMode = false,
}: LessonPlayerProps) {
  const { t } = useTranslation();
  const player = useLessonPlayer(entry, { random, moments, testMode });
  const [leaving, setLeaving] = useState(false);
  const { stage } = player;
  const inLesson = stage.name === 'exercise';
  const done = onFinished ?? onExit;
  const { lesson } = entry;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (inLesson) setLeaving(true);
      else onExit();
      return true;
    });
    return () => subscription.remove();
  }, [inLesson, onExit]);

  // D70: after the last exercise, Continue leads elsewhere: nothing to time.
  useEffect(() => {
    if (!inLesson) speed.cancel();
  }, [inLesson]);

  switch (stage.name) {
    case 'intro':
      return (
        <LessonIntro entry={entry} testMode={testMode} onStart={player.start} onClose={onExit} />
      );
    case 'exercise':
      return (
        <>
          <ExerciseView
            key={stage.session.answered - (stage.checked ? 1 : 0)}
            stage={stage}
            progress={player.progress ?? { done: 0, total: 1 }}
            courseId={courseColorId(lesson.course)}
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
          fromMinutes={stage.fromMinutes}
          fromStreak={stage.fromStreak}
          reflection={entry.lesson.reflection}
          testMode={testMode}
          onContinue={() => {
            if (!player.toMilestone()) done();
          }}
        />
      );
    case 'milestone':
      if (stage.completion.kind === 'person') {
        return (
          <PersonComplete
            level={stage.completion.level}
            lang={lesson.lang}
            moment={stage.moment}
            onOpenPerson={onOpenPerson ?? (() => done())}
            onContinue={done}
          />
        );
      }
      return stage.completion.kind === 'course' ? (
        <CourseComplete
          courseId={lesson.course}
          courseTitle={courseTitle(lesson.course, lesson.lang, t)}
          date={stage.result.localDate}
          lang={lesson.lang}
          moment={stage.moment}
          onContinue={done}
        />
      ) : (
        <LevelComplete
          courseId={lesson.course}
          courseTitle={courseTitle(lesson.course, lesson.lang, t)}
          level={stage.completion.level}
          nextLevel={stage.completion.nextLevel}
          lang={lesson.lang}
          moment={stage.moment}
          onContinue={done}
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
