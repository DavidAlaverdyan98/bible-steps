import { router } from 'expo-router';

import { PeopleScreen } from '@/features/people/PeopleScreen';
import { usePeople } from '@/state/people';

export default function PeopleRoute() {
  const people = usePeople();
  return (
    <PeopleScreen
      people={people}
      onOpenPerson={(personId) =>
        router.push({ pathname: '/people/[personId]', params: { personId } })
      }
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/courses'))}
    />
  );
}
