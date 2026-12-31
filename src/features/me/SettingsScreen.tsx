import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useState, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { LANGUAGE_INFO } from '@/domain/languages.ts';
import { env, previewToolsShown } from '@/config/env';
import { SUPPORT_EMAIL, supportMailto } from '@/config/support';
import type { Lang } from '@/domain/types.ts';
import { formatDateTime } from '@/i18n/format';
import { log } from '@/lib/log';
import { moments } from '@/lib/moments';
import { useProgress } from '@/state/progress';
import {
  useContentLanguage,
  useLessonToRedo,
  useSyncSummary,
  type SyncSummary,
} from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { ListItem } from '@/ui/ListItem';
import { Screen } from '@/ui/Screen';
import { HeroSheet } from '@/ui/HeroSheet';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { ChallengePushSetting, type ChallengePushSettingProps } from '../push/ChallengePushSetting';
import { ReminderSettings } from '../reminders/ReminderSettings';
import { TestBuildNote } from './TestBuildNote';
import { GoalSheet, LanguageSheet } from './SettingSheets';

/**
 * D61: the quiet sync status: what waits, when it last saved, and how many lessons the server
 * refused (no alarm anywhere else).
 */
function syncLines(sync: SyncSummary, t: TFunction, lang: Lang): string {
  const lines = [
    sync.waiting > 0 ? t('me.syncWaiting', { count: sync.waiting }) : t('me.syncAllSaved'),
    sync.lastSyncAt
      ? t('me.syncLast', {
          time: formatDateTime(sync.lastSyncAt, lang),
        })
      : t('me.syncNever'),
  ];
  if (sync.notSaved > 0) lines.push(t('me.syncNotSaved', { count: sync.notSaved }));
  return lines.join('\n');
}

type Open = 'language' | 'goal' | 'reset' | 'resetSure' | null;

export type SettingsScreenProps = {
  onBack: () => void;
  devTools?: ReactNode;
  /** Signed in: the user's username, or null when not chosen yet (R26, Step 4). */
  username?: string | null | undefined;
  /** Signed in: Profile (S18, username and preset avatar). */
  onOpenProfile?: (() => void) | undefined;
  /** Signed in: Account (S13): email, sign out, delete account. */
  onOpenAccount?: (() => void) | undefined;
  /** Signed in: Blocked users (R36). */
  onOpenBlocked?: (() => void) | undefined;
  /** D101: opens a lesson to do again. */
  onOpenLesson?: ((lessonId: string) => void) | undefined;
  /** Signed in: sync at once (the same as pulling down on Home, for screen-reader users too). */
  onSyncNow?: (() => Promise<unknown>) | undefined;
  /** Signed in: Challenge notifications (R40). */
  challengePush?: ChallengePushSettingProps | undefined;
};

/** S10 → Settings (D87): every setting, the account, sync status, help and development tools. */
export function SettingsScreen({
  onBack,
  devTools,
  username,
  onOpenProfile,
  onOpenAccount,
  onOpenBlocked,
  onOpenLesson,
  onSyncNow,
  challengePush,
}: SettingsScreenProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const goal = useSettings((s) => s.dailyGoal);
  const soundEffects = useSettings((s) => s.soundEffects);
  const sync = useSyncSummary();
  const redo = useLessonToRedo();
  const [syncing, setSyncing] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const canReset = previewToolsShown(env);
  const version = Constants.expoConfig?.version ?? '?';

  const openPage = (url: string) => {
    WebBrowser.openBrowserAsync(url).catch(() => log.warn('A web page could not be opened'));
  };
  // D80: no mail app → the address stays on screen to copy by hand.
  const contactUs = () => {
    Linking.openURL(supportMailto()).catch(() =>
      log.warn('No mail app could open the support address'),
    );
  };
  const toggleSounds = (enabled: boolean) => {
    useSettings.getState().setSoundEffects(enabled);
    if (enabled) moments.select();
  };

  return (
    <>
      <Screen scroll>
        <View style={styles.top}>
          <IconButton icon="arrow-back" label={t('me.back')} onPress={onBack} />
          <Text variant="title" accessibilityRole="header" style={styles.title}>
            {t('me.settings')}
          </Text>
        </View>
        <TestBuildNote />
        <View>
          {onOpenProfile ? (
            <ListItem
              title={t('me.profile')}
              subtitle={username ? `@${username}` : t('me.profileChoose')}
              onPress={onOpenProfile}
            />
          ) : null}
          {onOpenAccount ? (
            <ListItem
              title={t('me.account')}
              subtitle={t('me.accountNote')}
              onPress={onOpenAccount}
            />
          ) : null}
          {onOpenBlocked ? <ListItem title={t('me.blocked')} onPress={onOpenBlocked} /> : null}
          {sync ? <ListItem title={t('me.sync')} subtitle={syncLines(sync, t, lang)} /> : null}
          {redo && onOpenLesson ? (
            // D101: refused even after its retry; done again, the lessons behind it follow.
            <ListItem
              title={t('me.redoLesson', { lesson: redo.title })}
              onPress={() => onOpenLesson(redo.lessonId)}
            />
          ) : null}
          {sync && onSyncNow ? (
            <Button
              label={t('me.syncNow')}
              variant="ghost"
              disabled={syncing}
              onPress={() => {
                setSyncing(true);
                void onSyncNow().finally(() => setSyncing(false));
              }}
            />
          ) : null}
          <ListItem
            title={t('me.language')}
            subtitle={LANGUAGE_INFO[lang].nativeName}
            onPress={() => setOpen('language')}
          />
          <ListItem
            title={t('me.goal')}
            subtitle={t('me.goalValue', { count: goal })}
            onPress={() => setOpen('goal')}
          />
          <ReminderSettings />
          {challengePush ? <ChallengePushSetting {...challengePush} /> : null}
          <ListItem
            title={t('me.soundEffects')}
            toggle={{ value: soundEffects, onChange: toggleSounds }}
          />
          {env.feedbackUrl ? (
            <ListItem title={t('me.feedback')} onPress={() => openPage(env.feedbackUrl ?? '')} />
          ) : null}
          <ListItem title={t('me.contact')} subtitle={SUPPORT_EMAIL} onPress={contactUs} />
          {/* R27, privacy.md: the documents the user agreed to, from the build's settings. */}
          {env.privacyUrl ? (
            <ListItem title={t('me.privacy')} onPress={() => openPage(env.privacyUrl ?? '')} />
          ) : null}
          {env.termsUrl ? (
            <ListItem title={t('me.terms')} onPress={() => openPage(env.termsUrl ?? '')} />
          ) : null}
          <ListItem
            title={t('me.about')}
            subtitle={t('me.aboutValue', { version, channel: env.contentChannel })}
          />
          {canReset ? <ListItem title={t('me.reset')} onPress={() => setOpen('reset')} /> : null}
        </View>
        {devTools ? (
          <View style={styles.dev}>
            <Text variant="label" color="textMuted">
              {t('me.developer')}
            </Text>
            {devTools}
          </View>
        ) : null}
      </Screen>

      <LanguageSheet visible={open === 'language'} onClose={close} />
      <GoalSheet visible={open === 'goal'} onClose={close} />
      {/* Two confirmations before anything is deleted. */}
      <HeroSheet
        visible={open === 'reset'}
        onRequestClose={close}
        variant="danger"
        title={t('me.resetTitle')}
        line={t('me.resetBody')}
        primary={{ label: t('common.cancel'), onPress: close }}
        secondary={{ label: t('me.resetConfirm'), onPress: () => setOpen('resetSure') }}
      />
      <HeroSheet
        visible={open === 'resetSure'}
        onRequestClose={close}
        variant="danger"
        title={t('me.resetSureTitle')}
        line={t('me.resetSureBody')}
        primary={{ label: t('common.cancel'), onPress: close }}
        secondary={{
          label: t('me.resetFinal'),
          destructive: true,
          onPress: () => {
            useProgress.getState().resetAll();
            close();
          },
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  title: { flex: 1 },
  dev: { gap: spacing.m },
});
