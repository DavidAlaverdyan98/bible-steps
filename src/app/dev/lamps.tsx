import { Redirect } from 'expo-router';
import { useState } from 'react';

import { LampStylesPreview } from '@/features/dev/LampStylesPreview';
import type { ColorScheme } from '@/ui/tokens';

/** D92, development builds only: the lamp styles and the supporter badge. */
export default function LampStylesScreen() {
  const [scheme, setScheme] = useState<ColorScheme>('light');
  if (!__DEV__) return <Redirect href="/" />;
  return <LampStylesPreview scheme={scheme} onSchemeChange={setScheme} />;
}
