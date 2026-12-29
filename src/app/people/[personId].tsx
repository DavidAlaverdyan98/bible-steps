import { router, useLocalSearchParams } from 'expo-router';

import { PersonScreen } from '@/features/people/PersonScreen';
import { usePeople } from '@/state/people';

export default function PersonRoute() {
  const { personId } = useLocalSearchParams<{ personId: string }>();
  const people = usePeople();
  return (
    <PersonScreen
      view={people.find((p) => p.person.id === personId) ?? null}
      people={people}
      // D96: from a person's page a lesson opens without adding its course (R5, R7).
      onOpenLesson={(lessonId) =>
        router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } })
      }
      onOpenPerson={(id) =>
        router.push({ pathname: '/people/[personId]', params: { personId: id } })
      }
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/people'))}
    />
  );
}
