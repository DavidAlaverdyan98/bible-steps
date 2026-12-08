import { router } from 'expo-router';

import { HomePlaceholder } from '@/features/home/HomePlaceholder';

export default function HomeScreen() {
  return (
    <HomePlaceholder onOpenGallery={__DEV__ ? () => router.push('/dev/components') : undefined} />
  );
}
