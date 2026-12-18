import { router } from 'expo-router';

import { accountDeps, syncAccount } from '@/features/account/appAccount';
import { HomeScreen } from '@/features/home/HomeScreen';
import { useAccount } from '@/state/account';

export default function HomeTab() {
  const signedIn = useAccount((s) => s.userId !== null && s.consent === 'none');
  const deps = signedIn ? accountDeps() : null;
  return (
    <HomeScreen
      onOpenLesson={(lessonId) =>
        router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } })
      }
      onOpenCourses={() => router.navigate('/courses')}
      onOpenPractice={() => router.push('/practice')}
      onRefresh={deps ? () => syncAccount(deps) : undefined}
    />
  );
}
