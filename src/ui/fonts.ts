import { NotoSansArmenian_400Regular } from '@expo-google-fonts/noto-sans-armenian/400Regular';
import { NotoSansArmenian_600SemiBold } from '@expo-google-fonts/noto-sans-armenian/600SemiBold';
import { NotoSansArmenian_700Bold } from '@expo-google-fonts/noto-sans-armenian/700Bold';
import { NotoSansArmenian_800ExtraBold } from '@expo-google-fonts/noto-sans-armenian/800ExtraBold';
import { NotoSansArmenian_900Black } from '@expo-google-fonts/noto-sans-armenian/900Black';
import { useFonts } from 'expo-font';

import { fontFamily } from './tokens';

/** Loads the five weights of Noto Sans Armenian (D28). Returns true when they are ready. */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    [fontFamily[400]]: NotoSansArmenian_400Regular,
    [fontFamily[600]]: NotoSansArmenian_600SemiBold,
    [fontFamily[700]]: NotoSansArmenian_700Bold,
    [fontFamily[800]]: NotoSansArmenian_800ExtraBold,
    [fontFamily[900]]: NotoSansArmenian_900Black,
  });
  // If a font fails to load, carry on with the system font rather than a blank screen.
  return loaded || error !== null;
}
