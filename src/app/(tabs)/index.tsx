import { router } from 'expo-router';

import { accountDeps, syncAccount } from '@/features/account/appAccount';
import {
  GuestLine,
  SavedLessonsNote,
  SignUpReminderCard,
} from '@/features/account/SaveProgressCards';
import { sendSavedLessons } from '@/features/account/savedLessons';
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
      notices={
        <>
          {/* D104, D106: learning as a guest, and moving it to an account. */}
          <GuestLine />
          <SignUpReminderCard onSignUp={() => router.push('/sign-up')} />
          <SavedLessonsNote
            onOk={() => {
              if (deps) void sendSavedLessons(deps);
            }}
          />
        </>
      }
    />
  );
}
