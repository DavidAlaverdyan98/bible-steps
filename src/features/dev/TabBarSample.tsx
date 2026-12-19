import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { RoadTabBar } from '@/ui/RoadTabBar';

import { Section } from './GallerySections';

const routes = ['index', 'courses', 'friends', 'me'].map((name) => ({ name, key: name }));
const insets = { top: 0, bottom: 0, left: 0, right: 0 };

/** S05: the tab bar in the gallery's theme; tapping a tab moves the pill. */
export function TabBarSample() {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const titles = [t('tabs.home'), t('tabs.courses'), t('tabs.friends'), t('tabs.me')];
  const descriptors = Object.fromEntries(
    routes.map(({ key }, i) => [key, { options: { title: titles[i] } }]),
  );
  return (
    <Section name="RoadTabBar">
      <RoadTabBar
        state={{ index, routes }}
        insets={insets}
        descriptors={descriptors}
        emitter={{
          emit: (event) => ({ ...event, defaultPrevented: false, preventDefault: () => {} }),
        }}
        navigateToTab={(key) => setIndex(routes.findIndex((r) => r.key === key))}
      />
    </Section>
  );
}
