import { router } from 'expo-router';

import { accountDeps } from '@/features/account/appAccount';
import { HomeScreen } from '@/features/home/HomeScreen';
import { useAccount } from '@/state/account';

export default function HomeTab() {
  const signedIn = useAccount((s) => s.userId !== null && s.consent === 'none');
  const sync = signedIn ? accountDeps()?.sync : undefined;
  return (
    <HomeScreen
      onOpenLesson={(lessonId) =>
        router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } })
      }
      onOpenCourses={() => router.navigate('/courses')}
      onOpenPractice={() => router.push('/practice')}
      onRefresh={sync ? () => sync.syncNow() : undefined}
    />
  );
}
