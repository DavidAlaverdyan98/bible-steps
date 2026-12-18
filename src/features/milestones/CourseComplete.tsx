import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type HostInstance } from 'react-native';

import { getCourses } from '@/content/loader';
import type { ContentLanguage } from '@/content/schema';
import type { LocalDate } from '@/domain/time.ts';
import { formatLongDate } from '@/i18n/format';
import { log } from '@/lib/log';
import type { MomentResult } from '@/lib/moments';
import { shareViewAsImage } from '@/lib/shareImage';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Confetti } from '@/ui/Confetti';
import { Hero } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { courseColorId, spacing } from '@/ui/tokens';

import { useCourseActions } from '../courses/useCourseActions';
import { Certificate } from './Certificate';

export type CourseCompleteProps = {
  courseId: string;
  courseTitle: string;
  date: LocalDate;
  lang: ContentLanguage;
  moment: MomentResult;
  onContinue: () => void;
};

/** S16, course: "Course complete", the date, a certificate to share, other courses (D67). */
export function CourseComplete(props: CourseCompleteProps) {
  const { courseId, courseTitle, date, lang, moment, onContinue } = props;
  const { t } = useTranslation();
  const certificate = useRef<HostInstance>(null);
  const [sharing, setSharing] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const active = useSettings((s) => s.activeCourses);
  const actions = useCourseActions();
  const [added, setAdded] = useState<string[]>([]);
  const all = getCourses();
  const others = (all.ok ? all.value : []).filter(
    (c) => c.id !== courseId && !active.some((a) => a.courseId === c.id && a.active),
  );
  const shown = (all.ok ? all.value : []).filter((c) => others.includes(c) || added.includes(c.id));
  const when = formatLongDate(date, lang);

  const share = () => {
    setSharing(true);
    setShareFailed(false);
    void shareViewAsImage(certificate, t('milestone.shareDialog')).then((r) => {
      setSharing(false);
      if (!r.ok) {
        log.warn(`The certificate could not be shared: ${r.error}`);
        setShareFailed(true);
      }
    });
  };

  return (
    <Screen scroll footer={<Button label={t('common.continue')} onPress={onContinue} fullWidth />}>
      <View style={styles.center}>
        <Hero
          mood={moment.mood}
          size="l"
          say={moment.line ? t(moment.line.key, moment.line.values ?? {}) : undefined}
        />
        <Text variant="title" align="center">
          {t('milestone.courseTitle')}
        </Text>
      </View>
      <Certificate ref={certificate} courseTitle={courseTitle} date={when} />
      <Button
        label={t('milestone.share')}
        variant="secondary"
        onPress={share}
        disabled={sharing}
        fullWidth
      />
      {shareFailed ? (
        <Text color="textMuted" accessibilityLiveRegion="polite">
          {t('milestone.shareFailed')}
        </Text>
      ) : null}
      {shown.length > 0 ? (
        <View style={styles.others}>
          <Text variant="heading" accessibilityRole="header">
            {t('milestone.othersTitle')}
          </Text>
          {shown.map((c) => {
            const isAdded = added.includes(c.id);
            return (
              <Card key={c.id}>
                <View style={styles.course}>
                  <Text variant="label">{c.title[lang]}</Text>
                  <Text color="textMuted">{c.description[lang]}</Text>
                  <Button
                    label={isAdded ? t('milestone.added') : t('courses.add')}
                    spokenLabel={
                      isAdded ? undefined : t('courses.addLabel', { course: c.title[lang] })
                    }
                    variant="secondary"
                    disabled={isAdded}
                    onPress={() => {
                      actions.add(c.id);
                      setAdded((a) => [...a, c.id]);
                    }}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}
      <Confetti burstKey={moment.confetti ? 1 : 0} courseId={courseColorId(courseId)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.m },
  others: { gap: spacing.m },
  course: { gap: spacing.s },
});
