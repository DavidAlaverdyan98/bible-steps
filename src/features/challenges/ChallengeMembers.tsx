import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ChallengeMember } from '@/api/challengesApi';
import type { Lang } from '@/domain/types.ts';
import { toLang } from '@/domain/languages.ts';
import type { FriendsDeps } from '@/features/friends/friendsFlow';
import { PersonRow } from '@/features/friends/PersonRow';
import { BlockSheet, ReportSheet, type Person } from '@/features/friends/SafetySheets';
import { formatNumber } from '@/i18n/format';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { HeroSheet } from '@/ui/HeroSheet';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, spacing } from '@/ui/tokens';

export type ChallengeMembersProps = {
  /** Already in join order (D38): this list never sorts by points. */
  members: ChallengeMember[];
  /** Block and Report on a co-member (D78); null when accounts are off. */
  friendsDeps: FriendsDeps | null;
  /** After a block: the list reloads, and that person is hidden from now on. */
  onBlocked: () => void;
};

type Open = { kind: 'menu' | 'block' | 'report'; person: Person } | null;

/** S23's members: avatar, username and a small number each. No ranks, bars or crowns (D38). */
export function ChallengeMembers({ members, friendsDeps, onBlocked }: ChallengeMembersProps) {
  const { t, i18n } = useTranslation();
  const lang: Lang = toLang(i18n.language);
  const { colors } = useTheme();
  const [open, setOpen] = useState<Open>(null);
  const [reported, setReported] = useState(false);

  return (
    <View style={styles.list}>
      <Text variant="caption" color="textMuted" accessibilityRole="header">
        {t('challenges.members')}
      </Text>
      {reported ? (
        <Text color="successText" accessibilityLiveRegion="polite">
          {t('friends.profile.reported')}
        </Text>
      ) : null}
      {members.map((m) => {
        const name = m.isMe ? t('challenges.you') : (m.username ?? '—');
        const person = { userId: m.userId, username: m.username ?? '—' };
        return (
          <View
            key={m.userId}
            style={{ borderBottomWidth: borderWidth.thin, borderColor: colors.border }}
          >
            <PersonRow
              username={name}
              avatarId={m.avatarId}
              supporter={m.supporter}
              {...(m.status === 'invited' && { subtitle: t('challenges.invited') })}
              trailing={
                <View style={styles.trailing}>
                  {m.status === 'joined' ? (
                    <Text
                      variant="label"
                      color="textMuted"
                      accessibilityLabel={t('challenges.memberLabel', {
                        username: name,
                        count: m.points,
                      })}
                    >
                      {formatNumber(m.points, lang)}
                    </Text>
                  ) : null}
                  {!m.isMe && friendsDeps ? (
                    <IconButton
                      icon="ellipsis-horizontal"
                      label={t('challenges.memberOptions', { username: person.username })}
                      onPress={() => setOpen({ kind: 'menu', person })}
                    />
                  ) : null}
                </View>
              }
            />
          </View>
        );
      })}

      {open && friendsDeps ? (
        <>
          <HeroSheet
            visible={open.kind === 'menu'}
            title={open.person.username}
            line={t('challenges.memberLine')}
            onRequestClose={() => setOpen(null)}
            primary={{ label: t('common.cancel'), onPress: () => setOpen(null) }}
          >
            <Button
              label={t('friends.profile.block')}
              variant="secondary"
              onPress={() => setOpen({ kind: 'block', person: open.person })}
              fullWidth
            />
            <Button
              label={t('friends.profile.report')}
              variant="secondary"
              onPress={() => setOpen({ kind: 'report', person: open.person })}
              fullWidth
            />
          </HeroSheet>
          <BlockSheet
            visible={open.kind === 'block'}
            person={open.person}
            deps={friendsDeps}
            onClose={() => setOpen(null)}
            onDone={() => {
              setOpen(null);
              onBlocked();
            }}
          />
          <ReportSheet
            visible={open.kind === 'report'}
            person={open.person}
            deps={friendsDeps}
            onClose={() => setOpen(null)}
            onDone={() => {
              setOpen(null);
              setReported(true);
            }}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
