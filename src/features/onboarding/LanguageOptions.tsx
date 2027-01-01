import { StyleSheet, View } from 'react-native';

import { LANGUAGE_INFO, LANGUAGES, type Lang } from '@/domain/languages.ts';
import { Button } from '@/ui/Button';
import { spacing } from '@/ui/tokens';

export type LanguageOptionsProps = {
  current: Lang;
  inSheet?: boolean;
  onChoose: (language: Lang) => void;
};

/** Հայերեն, English, Русский: each written in its own language, in every app language (R1, D99). */
export function LanguageOptions({ current, inSheet, onChoose }: LanguageOptionsProps) {
  return (
    <View style={styles.list}>
      {LANGUAGES.map((language) => (
        <Button
          key={language}
          label={LANGUAGE_INFO[language].nativeName}
          variant={language === current ? (inSheet ? 'safe' : 'primary') : 'secondary'}
          onPress={() => onChoose(language)}
          fullWidth
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.m } });
