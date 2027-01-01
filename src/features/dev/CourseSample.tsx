import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useRoadColors } from '@/ui/theme';
import { spacing } from '@/ui/tokens';

import { CourseCard } from '../courses/CourseCard';
import { Section } from './GallerySections';

export function CourseSample() {
  const { t } = useTranslation();
  const c = useRoadColors();
  const noop = () => {};
  return (
    <Section name="CourseCard · CourseIcon">
      <View style={{ backgroundColor: c.sky, gap: spacing.m, padding: spacing.s }}>
        <CourseCard
          id="simple-bible"
          title={t('dev.sampleCourse')}
          description={t('dev.sampleStories')}
          progress={{ level: 2, done: 7 }}
          total={15}
          levels={3}
          learning
          allLanguages
          onAction={noop}
          onRemove={noop}
        />
        <CourseCard
          id="deeper-bible"
          title={t('dev.sampleDeeper')}
          description={t('dev.sampleBooks')}
          progress={{ level: 1, done: 1 }}
          total={5}
          levels={1}
          learning={false}
          allLanguages
          onAction={noop}
          onRemove={noop}
        />
        <CourseCard
          id="apologetics"
          title={t('dev.sampleApologetics')}
          description={t('dev.sampleQuestions')}
          total={30}
          levels={3}
          learning={false}
          allLanguages
          onAction={noop}
        />
      </View>
    </Section>
  );
}
