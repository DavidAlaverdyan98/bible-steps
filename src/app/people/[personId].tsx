import { router, useLocalSearchParams } from 'expo-router';

import { useHeroPack } from '@/features/heroes/usePaidLesson';
import { PersonScreen } from '@/features/people/PersonScreen';
import { usePeople } from '@/state/people';

export default function PersonRoute() {
  const { personId } = useLocalSearchParams<{ personId: string }>();
  const people = usePeople();
  const view = people.find((p) => p.person.id === personId) ?? null;
  // D108: with Bible Heroes open, this hero's paid pack downloads now.
  useHeroPack(view?.person.order ?? null);
  return (
    <PersonScreen
      view={view}
      people={people}
      // D98: from a person's page a lesson opens without adding its course (R5, R7).
      onOpenLesson={(lessonId) =>
        // D108: a paid lesson without access opens the plans.
        view?.lessons.find((l) => l.lessonId === lessonId)?.state === 'paid'
          ? router.push('/heroes')
          : router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } })
      }
      onOpenPerson={(id) =>
        router.push({ pathname: '/people/[personId]', params: { personId: id } })
      }
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/people'))}
    />
  );
}
