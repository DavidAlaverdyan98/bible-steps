import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { HostInstance } from 'react-native';

import type { LessonWithState } from '@/state/selectors';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export type StoneSheetProps = {
  stone: LessonWithState | null;
  onStart: (lessonId: string) => void;
  onClose: () => void;
};

/** The small card a stone opens: title, passage in words, Start, or Repeat for a done lesson (D9). */
export function StoneSheet({ stone, onStart, onClose }: StoneSheetProps) {
  const { t } = useTranslation();
  const startRef = useRef<HostInstance>(null);
  const lesson = stone?.entry.lesson;
  return (
    <Sheet visible={stone !== null} onRequestClose={onClose} focusRef={startRef}>
      {lesson ? (
        <>
          <Text variant="heading">{lesson.title}</Text>
          <Text color="textMuted">{lesson.passageLabel}</Text>
          <Button
            ref={startRef}
            label={stone?.state === 'done' ? t('home.repeat') : t('home.start')}
            onPress={() => onStart(lesson.id)}
            fullWidth
          />
          <Button label={t('common.close')} variant="ghost" onPress={onClose} fullWidth />
        </>
      ) : null}
    </Sheet>
  );
}
