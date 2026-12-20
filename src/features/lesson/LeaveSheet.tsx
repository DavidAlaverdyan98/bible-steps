import { useTranslation } from 'react-i18next';

import { HeroSheet } from '@/ui/HeroSheet';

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
  return (
    <HeroSheet
      visible={visible}
      onRequestClose={onStay}
      variant="warning"
      title={t(practice ? 'practice.leaveTitle' : 'lesson.leaveTitle')}
      line={t(practice ? 'practice.leaveBody' : 'lesson.leaveBody')}
      primary={{ label: t('lesson.stay'), onPress: onStay }}
      secondary={{ label: t('lesson.leave'), onPress: onLeave }}
    />
  );
}
