import { router } from 'expo-router';

import { DevProgressPanel } from '@/features/dev/DevProgressPanel';
import { HomePlaceholder } from '@/features/home/HomePlaceholder';

export default function HomeScreen() {
  return (
    <HomePlaceholder
      onOpenGallery={__DEV__ ? () => router.push('/dev/components') : undefined}
      devPanel={
        __DEV__ ? (
          <DevProgressPanel
            onStartLesson={(lessonId) =>
              router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } })
            }
          />
        ) : null
      }
    />
  );
}
