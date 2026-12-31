import { NotoSansArmenian_400Regular } from '@expo-google-fonts/noto-sans-armenian/400Regular';
import { NotoSansArmenian_600SemiBold } from '@expo-google-fonts/noto-sans-armenian/600SemiBold';
import { NotoSansArmenian_700Bold } from '@expo-google-fonts/noto-sans-armenian/700Bold';
import { NotoSansArmenian_800ExtraBold } from '@expo-google-fonts/noto-sans-armenian/800ExtraBold';
import { NotoSansArmenian_900Black } from '@expo-google-fonts/noto-sans-armenian/900Black';
import { useFonts } from 'expo-font';

import { cyrillicFontFamily, fontFamily } from './tokens';

/**
 * Loads the five weights of Noto Sans Armenian (D28) and of Noto Sans for Cyrillic (D99). Returns
 * true when they are ready.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    [fontFamily[400]]: NotoSansArmenian_400Regular,
    [fontFamily[600]]: NotoSansArmenian_600SemiBold,
    [fontFamily[700]]: NotoSansArmenian_700Bold,
    [fontFamily[800]]: NotoSansArmenian_800ExtraBold,
    [fontFamily[900]]: NotoSansArmenian_900Black,
    [cyrillicFontFamily[400]]: require('../../assets/fonts/noto-sans/NotoSansCyr_400.ttf') as number,
    [cyrillicFontFamily[600]]: require('../../assets/fonts/noto-sans/NotoSansCyr_600.ttf') as number,
    [cyrillicFontFamily[700]]: require('../../assets/fonts/noto-sans/NotoSansCyr_700.ttf') as number,
    [cyrillicFontFamily[800]]: require('../../assets/fonts/noto-sans/NotoSansCyr_800.ttf') as number,
    [cyrillicFontFamily[900]]: require('../../assets/fonts/noto-sans/NotoSansCyr_900.ttf') as number,
  });
  // If a font fails to load, carry on with the system font rather than a blank screen.
  return loaded || error !== null;
}
