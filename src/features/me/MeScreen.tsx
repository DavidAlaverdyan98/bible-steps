import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View, type HostInstance } from 'react-native';

import { env } from '@/config/env';
import { SUPPORT_EMAIL, supportMailto } from '@/config/support';
import type { Lang } from '@/domain/types.ts';
import { formatDateTime } from '@/i18n/format';
import { today } from '@/lib/clock';
import { log } from '@/lib/log';
import { moments } from '@/lib/moments';
import { useProgress } from '@/state/progress';
import { useContentLanguage, useSyncSummary, type SyncSummary } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { ListItem } from '@/ui/ListItem';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { GoalOptions } from '../onboarding/GoalOptions';
import { ChallengePushSetting, type ChallengePushSettingProps } from '../push/ChallengePushSetting';
import { ReminderSettings } from '../reminders/ReminderSettings';
import { LanguageOptions } from '../onboarding/LanguageOptions';

/**
 * D61: Me's quiet sync status: what waits, when it last saved, and how many lessons the server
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

/** S10, Step 1 part: language, goal, feedback, About and (not in store builds) Reset progress. */
export function MeScreen({
  devTools,
  username,
  onOpenProfile,
  onOpenAccount,
  onOpenBlocked,
  onSyncNow,
  challengePush,
}: {
  devTools?: ReactNode;
  /** Signed in: the user's username, or null when not chosen yet (R26, Step 4). */
  username?: string | null | undefined;
  /** Signed in: Me → Profile (S18, username and preset avatar). */
  onOpenProfile?: (() => void) | undefined;
  /** Signed in: Me → Account (S13). */
  onOpenAccount?: (() => void) | undefined;
  /** Signed in: Me → Blocked users (R36). */
  onOpenBlocked?: (() => void) | undefined;
  /** Signed in: sync at once (the same as pulling down on Home, for screen-reader users too). */
  onSyncNow?: (() => Promise<unknown>) | undefined;
  /** Signed in: Me → Challenge notifications (R40). */
  challengePush?: ChallengePushSettingProps | undefined;
}) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const goal = useSettings((s) => s.dailyGoal);
  const soundEffects = useSettings((s) => s.soundEffects);
  const sync = useSyncSummary();
  const [syncing, setSyncing] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const langCloseRef = useRef<HostInstance>(null);
  const goalCloseRef = useRef<HostInstance>(null);
  const resetCancelRef = useRef<HostInstance>(null);
  const resetSureCancelRef = useRef<HostInstance>(null);
  const canReset = env.contentChannel !== 'production';
  const version = Constants.expoConfig?.version ?? '?';

  const chooseLanguage = (language: Lang) => {
    useSettings.getState().setUiLanguage(language);
    close();
  };
  const sendFeedback = (url: string) => {
    WebBrowser.openBrowserAsync(url).catch(() => log.warn('The feedback form could not be opened'));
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
        <Text variant="title">{t('me.title')}</Text>
        <View>
          {onOpenProfile ? (
            <ListItem
              title={t('me.profile')}
              subtitle={username ? `@${username}` : t('me.profileChoose')}
              onPress={onOpenProfile}
            />
          ) : null}
          {onOpenAccount ? <ListItem title={t('me.account')} onPress={onOpenAccount} /> : null}
          {onOpenBlocked ? <ListItem title={t('me.blocked')} onPress={onOpenBlocked} /> : null}
          {sync ? <ListItem title={t('me.sync')} subtitle={syncLines(sync, t, lang)} /> : null}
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
            subtitle={t(`common.languageName.${lang}`)}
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
            <ListItem
              title={t('me.feedback')}
              onPress={() => sendFeedback(env.feedbackUrl ?? '')}
            />
          ) : null}
          <ListItem title={t('me.contact')} subtitle={SUPPORT_EMAIL} onPress={contactUs} />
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

      <Sheet visible={open === 'language'} onRequestClose={close} focusRef={langCloseRef}>
        <Text variant="heading" accessibilityRole="header">
          {t('me.language')}
        </Text>
        <LanguageOptions current={lang} onChoose={chooseLanguage} />
        <Button
          ref={langCloseRef}
          label={t('common.close')}
          variant="ghost"
          onPress={close}
          fullWidth
        />
      </Sheet>
      <Sheet visible={open === 'goal'} onRequestClose={close} focusRef={goalCloseRef}>
        <Text variant="heading" accessibilityRole="header">
          {t('me.goal')}
        </Text>
        <GoalOptions
          value={goal}
          onChange={(minutes) => {
            useSettings.getState().setDailyGoal(minutes, today());
            close();
          }}
        />
        <Button
          ref={goalCloseRef}
          label={t('common.close')}
          variant="ghost"
          onPress={close}
          fullWidth
        />
      </Sheet>
      {/* Two confirmations before anything is deleted. */}
      <Sheet visible={open === 'reset'} onRequestClose={close} focusRef={resetCancelRef}>
        <Text variant="heading">{t('me.resetTitle')}</Text>
        <Text>{t('me.resetBody')}</Text>
        <Button
          label={t('me.resetConfirm')}
          variant="danger"
          onPress={() => setOpen('resetSure')}
          fullWidth
        />
        <Button
          ref={resetCancelRef}
          label={t('common.cancel')}
          variant="secondary"
          onPress={close}
          fullWidth
        />
      </Sheet>
      <Sheet visible={open === 'resetSure'} onRequestClose={close} focusRef={resetSureCancelRef}>
        <Text variant="heading">{t('me.resetSureTitle')}</Text>
        <Text>{t('me.resetSureBody')}</Text>
        <Button
          label={t('me.resetFinal')}
          variant="danger"
          onPress={() => {
            useProgress.getState().resetAll();
            close();
          }}
          fullWidth
        />
        <Button
          ref={resetSureCancelRef}
          label={t('common.cancel')}
          variant="secondary"
          onPress={close}
          fullWidth
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({ dev: { gap: spacing.m } });
