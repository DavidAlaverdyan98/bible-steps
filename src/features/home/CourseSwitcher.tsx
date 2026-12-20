import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { HostInstance } from 'react-native';

import { getCourses } from '@/content/loader';
import { useContentLanguage } from '@/state/selectors';
import { Button } from '@/ui/Button';
import { HeroSheet } from '@/ui/HeroSheet';

export type CourseSwitcherProps = {
  visible: boolean;
  /** Active course IDs, in the order to show them. */
  courseIds: string[];
  currentId: string | null;
  onChoose: (courseId: string) => void;
  onAllCourses: () => void;
  onClose: () => void;
};

/** S04: switch the course Home shows (R9), or go to the whole catalog (S14). */
export function CourseSwitcher({
  visible,
  courseIds,
  currentId,
  onChoose,
  onAllCourses,
  onClose,
}: CourseSwitcherProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const firstRef = useRef<HostInstance>(null);
  const courses = getCourses();
  const titleOf = (id: string) =>
    (courses.ok ? courses.value.find((c) => c.id === id)?.title[lang] : undefined) ?? id;
  return (
    <HeroSheet
      visible={visible}
      onRequestClose={onClose}
      focusRef={firstRef}
      title={t('home.yourCourses')}
      line={t('home.chooseCourseLine')}
    >
      {courseIds.map((id, i) => (
        <Button
          key={id}
          ref={i === 0 ? firstRef : undefined}
          label={titleOf(id)}
          spokenLabel={id === currentId ? t('home.current', { course: titleOf(id) }) : undefined}
          variant={id === currentId ? 'safe' : 'secondary'}
          onPress={() => onChoose(id)}
          fullWidth
        />
      ))}
      <Button label={t('home.allCourses')} variant="secondary" onPress={onAllCourses} fullWidth />
    </HeroSheet>
  );
}
