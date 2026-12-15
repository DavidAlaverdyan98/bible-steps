import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type HostInstance } from 'react-native';

import type { ChallengeMember } from '@/api/challengesApi';
import type { Lang } from '@/domain/types.ts';
import type { FriendsDeps } from '@/features/friends/friendsFlow';
import { PersonRow } from '@/features/friends/PersonRow';
import { BlockSheet, ReportSheet, type Person } from '@/features/friends/SafetySheets';
import { formatNumber } from '@/i18n/format';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { Sheet } from '@/ui/Sheet';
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
  const lang: Lang = i18n.language === 'hy' ? 'hy' : 'en';
  const { colors } = useTheme();
  const [open, setOpen] = useState<Open>(null);
  const [reported, setReported] = useState(false);
  const cancelRef = useRef<HostInstance>(null);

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
          <Sheet
            visible={open.kind === 'menu'}
            onRequestClose={() => setOpen(null)}
            focusRef={cancelRef}
          >
            <View style={styles.sheet}>
              <Text variant="heading" accessibilityRole="header">
                {open.person.username}
              </Text>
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
              <Button
                ref={cancelRef}
                label={t('common.cancel')}
                variant="ghost"
                onPress={() => setOpen(null)}
                fullWidth
              />
            </View>
          </Sheet>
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
  sheet: { gap: spacing.m },
});
