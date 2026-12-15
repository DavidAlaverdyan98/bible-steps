import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View, type HostInstance } from 'react-native';

import { REPORT_NOTE_MAX_LENGTH, REPORT_REASONS, type ReportReason } from '@/domain/config.ts';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import {
  borderWidth,
  fontFamily,
  maxFontSizeMultiplier,
  radius,
  sizes,
  spacing,
  typography,
} from '@/ui/tokens';

import { withSession, type FriendsDeps, type FriendsError } from './friendsFlow';

/* Block and Report as sheets (R36): on a friend's profile (S21) and on a co-member in a challenge
   (S23, D78). The friends function re-checks every action. */

export type Person = { userId: string; username: string };

type SheetProps = {
  visible: boolean;
  person: Person;
  deps: FriendsDeps;
  onClose: () => void;
  /** After it worked. */
  onDone: () => void;
};

function ErrorLine({ error }: { error: FriendsError | null }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <Text color="errorText" accessibilityLiveRegion="polite">
      {t(`friends.errors.${error}`)}
    </Text>
  );
}

/** "Block {{username}}?" with Block and Cancel. */
export function BlockSheet({ visible, person, deps, onClose, onDone }: SheetProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FriendsError | null>(null);
  const cancelRef = useRef<HostInstance>(null);

  const close = () => {
    if (busy) return;
    setError(null);
    onClose();
  };
  const block = async () => {
    setBusy(true);
    setError(null);
    const reply = await withSession(() => deps.api.act('block', person.userId), deps.refresh);
    setBusy(false);
    if (!reply.ok) return setError(reply.error);
    onDone();
  };

  return (
    <Sheet visible={visible} onRequestClose={close} focusRef={cancelRef}>
      <View style={styles.sheet}>
        <Text variant="heading" accessibilityRole="header">
          {t('friends.profile.blockTitle', { username: person.username })}
        </Text>
        <Text>{t('friends.profile.blockBody')}</Text>
        <ErrorLine error={error} />
        <Button
          label={t('friends.profile.block')}
          variant="danger"
          loading={busy}
          onPress={() => void block()}
          fullWidth
        />
        <Button ref={cancelRef} label={t('common.cancel')} variant="ghost" onPress={close} fullWidth />
      </View>
    </Sheet>
  );
}

/** A reason from the fixed list and an optional note of at most 200 characters (R36). */
export function ReportSheet({ visible, person, deps, onClose, onDone }: SheetProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FriendsError | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const cancelRef = useRef<HostInstance>(null);

  const close = () => {
    if (busy) return;
    setError(null);
    onClose();
  };
  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    const reply = await withSession(
      () => deps.api.report(person.userId, reason, note),
      deps.refresh,
    );
    setBusy(false);
    if (!reply.ok) return setError(reply.error);
    setReason(null);
    setNote('');
    onDone();
  };

  return (
    <Sheet visible={visible} onRequestClose={close} focusRef={cancelRef}>
      <View style={styles.sheet}>
        <Text variant="heading" accessibilityRole="header">
          {t('friends.profile.reportTitle', { username: person.username })}
        </Text>
        <Text>{t('friends.profile.reportBody')}</Text>
        <View accessibilityRole="radiogroup" style={styles.reasons}>
          {REPORT_REASONS.map((r) => {
            const selected = r === reason;
            return (
              <Pressable
                key={r}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={t(`friends.profile.reasons.${r}`)}
                onPress={() => setReason(r)}
                style={[
                  styles.reason,
                  {
                    borderColor: selected ? colors.primary : colors.border,
                    backgroundColor: selected ? colors.primarySoft : colors.surface,
                  },
                ]}
              >
                <Text variant="label">{t(`friends.profile.reasons.${r}`)}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          maxLength={REPORT_NOTE_MAX_LENGTH}
          multiline
          placeholder={t('friends.profile.noteLabel')}
          placeholderTextColor={colors.textMuted}
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          accessibilityLabel={t('friends.profile.noteLabel')}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
          ]}
        />
        <Text variant="caption" color="textMuted" align="right">
          {t('friends.profile.noteCount', { length: note.length, max: REPORT_NOTE_MAX_LENGTH })}
        </Text>
        <ErrorLine error={error} />
        <Button
          label={t('friends.profile.sendReport')}
          disabled={reason === null}
          loading={busy}
          onPress={() => void send()}
          fullWidth
        />
        <Button ref={cancelRef} label={t('common.cancel')} variant="ghost" onPress={close} fullWidth />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.m },
  reasons: { gap: spacing.s },
  reason: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.l,
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
  },
  input: {
    minHeight: sizes.buttonMinHeight * 2,
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
    fontFamily: fontFamily[700],
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    textAlignVertical: 'top',
  },
});
