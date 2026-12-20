import { useTranslation } from 'react-i18next';

import type { LessonWithState } from '@/state/selectors';
import { HeroSheet } from '@/ui/HeroSheet';

export type StoneSheetProps = {
  stone: LessonWithState | null;
  onStart: (lessonId: string) => void;
  onClose: () => void;
};

/** The small card a stone opens: title, passage in words, Start, or Repeat for a done lesson (D9). */
export function StoneSheet({ stone, onStart, onClose }: StoneSheetProps) {
  const { t } = useTranslation();
  const lesson = stone?.entry.lesson;
  return lesson ? (
    <HeroSheet
      visible
      onRequestClose={onClose}
      title={lesson.title}
      line={lesson.passageLabel}
      primary={{
        label: stone?.state === 'done' ? t('home.repeat') : t('home.start'),
        onPress: () => onStart(lesson.id),
      }}
    />
  ) : null;
}
