import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Lang } from '@/domain/types.ts';
import { Button } from '@/ui/Button';
import { spacing } from '@/ui/tokens';

export type LanguageOptionsProps = {
  current: Lang;
  inSheet?: boolean;
  onChoose: (language: Lang) => void;
};

const LANGUAGES: Lang[] = ['hy', 'en'];

/** «Հայերեն» and "English", each written in its own language (R1, S01). */
export function LanguageOptions({ current, inSheet, onChoose }: LanguageOptionsProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.list}>
      {LANGUAGES.map((language) => (
        <Button
          key={language}
          label={t(`common.languageName.${language}`)}
          variant={language === current ? (inSheet ? 'safe' : 'primary') : 'secondary'}
          onPress={() => onChoose(language)}
          fullWidth
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.m } });
