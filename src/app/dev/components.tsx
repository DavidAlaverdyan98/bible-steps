import { Redirect } from 'expo-router';
import { useState } from 'react';

import { ComponentGallery, type GalleryTheme } from '@/features/dev/ComponentGallery';

/** S25, development builds only. */
export default function ComponentsScreen() {
  const [theme, setTheme] = useState<GalleryTheme>('system');
  if (!__DEV__) return <Redirect href="/" />;
  return <ComponentGallery theme={theme} onThemeChange={setTheme} />;
}
