import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions, type HostInstance } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { moments } from '@/lib/moments';

import { Button, type ButtonProps } from './Button';
import { Hero, type HeroMood } from './hero/Hero';
import { IconButton } from './IconButton';
import { noOrphan } from './noOrphan';
import { Sheet, type SheetProps } from './Sheet';
import { Text } from './Text';
import { useTheme } from './theme';
import { borderWidth, radius, sizes, spacing } from './tokens';

const variants = {
  info: { tone: 'info', color: 'primaryText', mood: 'thinking' },
  warning: { tone: 'warning', color: 'warmText', mood: 'oops' },
  danger: { tone: 'danger', color: 'text', mood: 'sleepy' },
  celebration: { tone: 'celebration', color: 'warmText', mood: 'cheer' },
  correct: { tone: 'success', color: 'successText', mood: 'happy' },
  wrong: { tone: 'error', color: 'errorText', mood: 'oops' },
} as const;
export type HeroSheetVariant = keyof typeof variants;
type Action = Omit<ButtonProps, 'variant' | 'fullWidth' | 'ref'>;
type Props = Pick<
  SheetProps,
  'visible' | 'onRequestClose' | 'focusRef' | 'screen' | 'passThrough' | 'maxHeight' | 'onCover'
> & {
  renderList?: (header: ReactNode) => ReactNode;
  variant?: HeroSheetVariant;
  title: string;
  line?: string | null;
  children?: ReactNode;
  primary?: Action;
  secondary?: Action & { destructive?: boolean };
  /**
   * S09: the hero in the middle of the top edge, × in the corner, and the title and line centred
   * under it. The title is a little smaller so it stays on one line in every language.
   */
  centered?: boolean;
};

function EdgeHero({
  mood,
  glow,
  completion,
}: {
  mood: HeroMood;
  glow: boolean;
  completion: boolean;
}) {
  const { road } = useTheme();
  return (
    <View>
      {glow && (
        <Svg width={sizes.feedbackGlow} height={sizes.feedbackGlow} style={styles.glow}>
          <Defs>
            <RadialGradient id="answerGlow" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={road.glow} stopOpacity={0.7} />
              <Stop offset="0.5" stopColor={road.glow} stopOpacity={0.24} />
              <Stop offset="1" stopColor={road.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="50%" cy="50%" r="50%" fill="url(#answerGlow)" />
        </Svg>
      )}
      <Hero mood={mood} size="m" showStreakGrowth={completion} />
    </View>
  );
}

/** The safe action is always first. Only the final, explicit destructive action gets red. */
export function HeroSheet({
  variant = 'info',
  title,
  line,
  children,
  primary,
  secondary,
  renderList,
  centered = false,
  ...props
}: Props) {
  const { t } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const actionRef = useRef<HostInstance>(null);
  const titleRef = useRef<HostInstance>(null);
  const { tone, color, mood } = variants[variant];
  const feedback = variant === 'correct' || variant === 'wrong';
  const { onRequestClose, visible } = props;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (visible && !wasOpen.current && !feedback && variant !== 'celebration') moments.sheetOpen();
    wasOpen.current = visible;
  }, [visible, feedback, variant]);
  const available = Math.min(width, sizes.contentMaxWidth) - 2 * spacing.l - sizes.touchTarget;
  const beside = available >= sizes.hero.m + spacing.s + sizes.feedbackTextMin * fontScale;
  const destructive = secondary?.destructive;
  const actions = (
    <>
      {primary && (
        <Button
          {...primary}
          ref={actionRef}
          fullWidth
          variant={
            variant === 'correct' || variant === 'celebration'
              ? 'correct'
              : variant === 'wrong'
                ? 'acknowledge'
                : 'safe'
          }
        />
      )}
      {secondary && (
        <Button {...secondary} variant={destructive ? 'destructive' : 'secondary'} fullWidth />
      )}
    </>
  );
  const close = onRequestClose && (
    <IconButton icon="close" label={t('common.close')} onPress={onRequestClose} />
  );
  const header = centered ? (
    <View ref={titleRef} accessible={!primary} collapsable={false} style={styles.centered}>
      <Text variant="heading" color={color} align="center" accessibilityRole="header">
        {noOrphan(title)}
      </Text>
      {line ? (
        // S09: the line can change after the sync (too quick, D71): a screen reader hears it.
        <Text variant="label" align="center" accessibilityLiveRegion="polite">
          {line}
        </Text>
      ) : null}
    </View>
  ) : (
    <View style={styles.header}>
      <View
        ref={titleRef}
        accessible={!primary}
        collapsable={false}
        style={[styles.words, beside && styles.beside]}
      >
        <Text variant="title" color={color}>
          {title}
        </Text>
        {line ? <Text variant="label">{line}</Text> : null}
      </View>
      {close}
    </View>
  );
  const pinned = feedback || !!renderList || (props.screen && !secondary);
  return (
    <Sheet
      {...props}
      tone={tone}
      transparent={feedback}
      dismissOnBackdrop={!feedback}
      focusRef={props.focusRef ?? (primary ? actionRef : titleRef)}
      edgeDecoration={
        <EdgeHero
          completion={variant === 'celebration'}
          mood={mood}
          glow={variant === 'correct' || variant === 'celebration'}
        />
      }
      centerDecoration={centered}
      corner={centered ? close : undefined}
      listBody={!!renderList}
      footer={pinned ? actions : undefined}
    >
      {renderList ? (
        renderList(header)
      ) : (
        <>
          {header}
          {children}
        </>
      )}
      {!pinned && actions}
    </Sheet>
  );
}

export function SheetBox({ children, answer = false }: { children: ReactNode; answer?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: answer ? colors.answerBox : colors.surface,
          borderColor: answer ? colors.answerBorder : colors.border,
        },
      ]}
    >
      {children}
    </View>
  );
}
const styles = StyleSheet.create({
  glow: { position: 'absolute', left: (sizes.hero.m - sizes.feedbackGlow) / 2, top: spacing.xs },
  header: { flexDirection: 'row', alignItems: 'flex-start' },
  centered: { alignItems: 'center', gap: spacing.xs },
  words: { flex: 1, gap: spacing.xs },
  beside: { paddingLeft: sizes.hero.m + spacing.s },
  box: {
    borderRadius: radius.m,
    borderWidth: borderWidth.thin,
    padding: spacing.m,
    gap: spacing.xs,
  },
});
