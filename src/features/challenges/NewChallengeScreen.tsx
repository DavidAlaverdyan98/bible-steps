import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Friend } from '@/api/friendsApi';
import { CHALLENGE_MAX_MEMBERS, CHALLENGE_TARGETS, type ChallengeTarget } from '@/domain/config.ts';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

import { createChallenge, type ChallengesDeps, type ChallengesError } from './challengesFlow';

export type NewChallengeScreenProps = {
  friends: Friend[];
  deps: ChallengesDeps;
  onBack: () => void;
  onAddFriend: () => void;
  onCreated: (challengeId: string) => void;
};

const MAX_FRIENDS = CHALLENGE_MAX_MEMBERS - 1;
const DEFAULT_TARGET: ChallengeTarget = 20;

/** S24 New challenge (R38, D21, D78): pick 1–4 friends and a target; 7 days; everyone counts. */
export function NewChallengeScreen(props: NewChallengeScreenProps) {
  const { friends, deps, onBack, onAddFriend, onCreated } = props;
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState<ChallengeTarget>(DEFAULT_TARGET);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ChallengesError | null>(null);
  const [tooMany, setTooMany] = useState(false);

  const toggle = (userId: string, on: boolean) => {
    setError(null);
    if (!on) {
      setTooMany(false);
      return setPicked(picked.filter((id) => id !== userId));
    }
    if (picked.length >= MAX_FRIENDS) return setTooMany(true);
    setPicked([...picked, userId]);
  };

  const start = async () => {
    setBusy(true);
    setError(null);
    const reply = await createChallenge(deps, target, picked);
    setBusy(false);
    if (!reply.ok) return setError(reply.error);
    onCreated(reply.value.id);
  };

  return (
    <Screen
      scroll
      footer={
        friends.length > 0 ? (
          <Button
            label={t('challenges.new.start')}
            disabled={picked.length === 0}
            loading={busy}
            onPress={() => void start()}
            fullWidth
          />
        ) : undefined
      }
    >
      <IconButton icon="arrow-back" label={t('challenges.back')} onPress={onBack} />
      <Text variant="title" accessibilityRole="header">
        {t('challenges.new.title')}
      </Text>
      <Text color="textMuted">{t('challenges.new.explain')}</Text>

      {friends.length === 0 ? (
        <EmptyState
          mood="wave"
          line={t('challenges.new.noFriends')}
          action={{ label: t('friends.addFriend'), onPress: onAddFriend }}
        />
      ) : (
        <>
          <View style={styles.section}>
            <Text variant="label" accessibilityRole="header">
              {t('challenges.new.friends')}
            </Text>
            {friends.map((f) => (
              <Checkbox
                key={f.userId}
                label={f.username}
                checked={picked.includes(f.userId)}
                onChange={(on) => toggle(f.userId, on)}
              />
            ))}
            {tooMany ? (
              <Text color="textMuted" accessibilityLiveRegion="polite">
                {t('challenges.new.max')}
              </Text>
            ) : null}
          </View>

          <View style={styles.section}>
            <Text variant="label" accessibilityRole="header">
              {t('challenges.new.target')}
            </Text>
            <View accessibilityRole="radiogroup" style={styles.targets}>
              {CHALLENGE_TARGETS.map((n) => {
                const selected = n === target;
                const label = t('challenges.new.targetOption', { count: n });
                return (
                  <Pressable
                    key={n}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={label}
                    onPress={() => setTarget(n)}
                    style={[
                      styles.target,
                      {
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected ? colors.primarySoft : colors.surface,
                      },
                    ]}
                  >
                    <Text variant="label" align="center">
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {error ? (
            <Text color="errorText" accessibilityLiveRegion="polite">
              {t(`challenges.errors.${error}`)}
            </Text>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.s },
  targets: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  target: {
    minHeight: sizes.touchTarget,
    minWidth: sizes.touchTarget * 2,
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.m,
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
  },
});
