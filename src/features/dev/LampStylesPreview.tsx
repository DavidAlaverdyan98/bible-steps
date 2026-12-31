import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { toLang } from '@/domain/languages.ts';
import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { LAMP_STYLES } from '@/ui/hero/lampStyles';
import { HERO_MOODS } from '@/ui/hero/moods';
import { Screen } from '@/ui/Screen';
import { SupporterBadge, type SupporterBadgeSize } from '@/ui/SupporterBadge';
import { Text } from '@/ui/Text';
import { ThemeOverride } from '@/ui/theme';
import { spacing, type ColorScheme } from '@/ui/tokens';

import { Section } from './GallerySections';

type Props = { scheme: ColorScheme; onSchemeChange: (scheme: ColorScheme) => void };

const BADGE_SIZES: SupporterBadgeSize[] = ['l', 'm', 's', 'inline'];

/** Development only (D92): every lamp style in every mood, day and night, and the badge. */
export function LampStylesPreview({ scheme, onSchemeChange }: Props) {
  return (
    <ThemeOverride scheme={scheme}>
      <PreviewContent scheme={scheme} onSchemeChange={onSchemeChange} />
    </ThemeOverride>
  );
}

function PreviewContent({ scheme, onSchemeChange }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  return (
    <Screen scroll>
      <Text variant="title">{t('dev.lampStyles')}</Text>
      <View style={styles.row}>
        {(['light', 'dark'] as const).map((id) => (
          <Button
            key={id}
            label={t(id === 'light' ? 'dev.themeLight' : 'dev.themeDark')}
            variant={scheme === id ? 'primary' : 'secondary'}
            onPress={() => onSchemeChange(id)}
          />
        ))}
      </View>
      {LAMP_STYLES.map((style) => (
        <Section key={style.id} name={style.name[lang]}>
          <View style={styles.wrap}>
            {HERO_MOODS.map((mood) => (
              <View key={mood} style={styles.mood}>
                <Hero mood={mood} size="m" lampStyle={style.id} />
                <Text variant="caption" color="textMuted">
                  {mood}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      ))}
      {/* The crown and the leaf stand out of the body: they must not be cut off when small. */}
      <Section name={t('dev.lampSmall')}>
        <View style={styles.wrap}>
          {LAMP_STYLES.map((style) => (
            <View key={style.id} style={styles.mood}>
              <Hero mood="idle" size="road" lampStyle={style.id} />
              <Hero mood="wave" size="s" lampStyle={style.id} />
            </View>
          ))}
        </View>
      </Section>
      <Section name={t('dev.supporterBadge')}>
        <View style={styles.row}>
          {BADGE_SIZES.map((size) => (
            <SupporterBadge key={size} size={size} />
          ))}
        </View>
        <View style={styles.inline}>
          <Text variant="label">{t('support.badge')}</Text>
          <SupporterBadge />
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.l },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l, justifyContent: 'center' },
  mood: { alignItems: 'center', gap: spacing.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
