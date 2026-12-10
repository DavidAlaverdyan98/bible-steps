import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { HostInstance } from 'react-native';

import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export type LeaveSheetProps = {
  visible: boolean;
  onLeave: () => void;
  onStay: () => void;
  /** Says "Practice" instead of "lesson" (S15). */
  practice?: boolean;
};

/** "Leave the lesson?" Leaving discards the session; nothing is saved (D31). */
export function LeaveSheet({ visible, onLeave, onStay, practice = false }: LeaveSheetProps) {
  const { t } = useTranslation();
  const stayRef = useRef<HostInstance>(null);
  return (
    <Sheet visible={visible} onRequestClose={onStay} focusRef={stayRef}>
      <Text variant="heading">{t(practice ? 'practice.leaveTitle' : 'lesson.leaveTitle')}</Text>
      <Text>{t(practice ? 'practice.leaveBody' : 'lesson.leaveBody')}</Text>
      <Button label={t('lesson.leave')} variant="danger" onPress={onLeave} fullWidth />
      <Button
        ref={stayRef}
        label={t('lesson.stay')}
        variant="secondary"
        onPress={onStay}
        fullWidth
      />
    </Sheet>
  );
}
