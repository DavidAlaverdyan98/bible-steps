import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { LANGUAGE_INFO } from '@/domain/languages.ts';
import { AVATAR_IDS } from '@/domain/avatars.ts';
import { setUiLanguage, UI_LANGUAGES } from '@/i18n';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { ThemeOverride } from '@/ui/theme';
import type { ColorScheme } from '@/ui/tokens';
import { spacing } from '@/ui/tokens';

import { CourseSample } from './CourseSample';
import { ExerciseSamples } from './ExerciseSamples';
import { HeroAndFeedback, Learning, TextAndButtons } from './GallerySections';
import { MeSample } from './MeSample';
import { SupportDevPanel } from './SupportDevPanel';
import { TabBarSample } from './TabBarSample';

export type GalleryTheme = ColorScheme | 'system';

type Props = { theme: GalleryTheme; onThemeChange: (theme: GalleryTheme) => void };

/** S25: every component, the hero's eight moods, both themes and both languages. */
export function ComponentGallery({ theme, onThemeChange }: Props) {
  const content = <GalleryContent theme={theme} onThemeChange={onThemeChange} />;
  return theme === 'system' ? content : <ThemeOverride scheme={theme}>{content}</ThemeOverride>;
}

function GalleryContent({ theme, onThemeChange }: Props) {
  const { t, i18n } = useTranslation();
  const themes: { id: GalleryTheme; label: string }[] = [
    { id: 'system', label: t('dev.themeSystem') },
    { id: 'light', label: t('dev.themeLight') },
    { id: 'dark', label: t('dev.themeDark') },
  ];
  return (
    <Screen scroll>
      <Text variant="title">{t('dev.title')}</Text>
      <Text variant="label">{t('dev.theme')}</Text>
      <View style={styles.row}>
        {themes.map(({ id, label }) => (
          <Button
            key={id}
            label={label}
            variant={theme === id ? 'primary' : 'secondary'}
            onPress={() => onThemeChange(id)}
          />
        ))}
      </View>
      <Text variant="label">{t('dev.language')}</Text>
      <View style={styles.row}>
        {UI_LANGUAGES.map((lang) => (
          <Button
            key={lang}
            label={LANGUAGE_INFO[lang].nativeName}
            variant={i18n.language === lang ? 'primary' : 'secondary'}
            onPress={() => setUiLanguage(lang)}
          />
        ))}
      </View>
      <SupportDevPanel />
      <TextAndButtons />
      <Learning />
      <ExerciseSamples />
      <HeroAndFeedback />
      <CourseSample />
      <MeSample />
      <TabBarSample />
      <Text variant="label">{t('profile.avatarLabel')}</Text>
      <View style={styles.row}>
        {AVATAR_IDS.map((id) => (
          <Avatar key={id} id={id} size="m" accessibilityLabel={t(`profile.avatars.${id}`)} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
});
