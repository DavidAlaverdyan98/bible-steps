import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { LANGUAGE_INFO } from '@/domain/languages.ts';
import type { AvatarId } from '@/domain/avatars.ts';
import { isActiveSupporter, showsSupportRow } from '@/domain/support.ts';
import { formatTime } from '@/i18n/format';
import { useCourseProgress, useLifetimeTotals, useWeekLamps } from '@/state/me';
import { useContentLanguage, useStreak } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { lampStyle } from '@/ui/hero/lampStyles';
import { IconButton } from '@/ui/IconButton';
import { ListItem } from '@/ui/ListItem';
import { SceneCard } from '@/ui/SceneCard';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { spacing } from '@/ui/tokens';

import { useNotificationPermission } from '../reminders/useNotificationPermission';
import {
  useFakeStore,
  useHeroLamp,
  useSupportEnabled,
  useSupportInfo,
} from '../support/useSupport';
import { MyCoursesCard } from './MyCoursesCard';
import { ProfileRow } from './ProfileRow';
import { GoalSheet, LanguageSheet, ReminderSheet } from './SettingSheets';
import { StatTiles } from './StatTiles';
import { StreakWeekCard } from './StreakWeekCard';
import { SaveProgressCard } from '../account/SaveProgressCards';
import { SupportCard } from './SupportCard';
import { TestBuildNote } from './TestBuildNote';

type Open = 'goal' | 'reminders' | 'language' | null;

export type MeScreenProps = {
  /** Signed in: the username, or null when not chosen yet. Undefined without an account. */
  username?: string | null | undefined;
  avatarId?: AvatarId | null | undefined;
  /** Signed in: Edit → Profile (S18). */
  onOpenProfile?: (() => void) | undefined;
  /** The gear and "All settings": the Settings screen (D87). */
  onOpenSettings: () => void;
  /** D92, support on: My lamps. */
  onOpenLamps?: (() => void) | undefined;
  /**
   * D92: the Support card, for someone who isn't (or no longer is) a supporter. Undefined (support
   * off, or this store off) hides it. Signed out it opens S11 first (D104).
   */
  onOpenSupport?: (() => void) | undefined;
  /** D104: no account on a build with accounts: the "Save your progress" card opens S11. */
  onSaveProgress?: (() => void) | undefined;
};

/**
 * S10 (D87): profile, the streak and this week's lamps, all-time stats (D86), my courses, and the
 * three quick settings. Everything else is one tap away in Settings.
 */
export function MeScreen({
  username,
  avatarId,
  onOpenProfile,
  onOpenSettings,
  onOpenLamps,
  onOpenSupport,
  onSaveProgress,
}: MeScreenProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const road = useRoadColors();
  const goal = useSettings((s) => s.dailyGoal);
  const reminders = useSettings((s) => s.reminders);
  const { permission } = useNotificationPermission();
  const remindersOn = reminders.enabled && permission !== 'denied';
  const streak = useStreak();
  const week = useWeekLamps();
  const totals = useLifetimeTotals();
  const courses = useCourseProgress();
  // D92: with the support flag off (or signed out) the info is "not a supporter": nothing shows.
  const supportOn = useSupportEnabled();
  const support = useSupportInfo();
  const testPayment = useFakeStore();
  const lamp = useHeroLamp();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  return (
    <>
      <Screen scroll aboveTabs background={road.sky}>
        <View style={styles.top}>
          <Text variant="title" accessibilityRole="header" style={styles.title}>
            {t('me.title')}
          </Text>
          <IconButton icon="settings-outline" label={t('me.settings')} onPress={onOpenSettings} />
        </View>
        <TestBuildNote />
        <ProfileRow
          username={username}
          avatarId={avatarId ?? null}
          firstDay={totals.firstDay}
          supporter={isActiveSupporter(support.status)}
          onEdit={onOpenProfile}
        />
        <StreakWeekCard streak={streak.current} week={week} />
        {onSaveProgress ? <SaveProgressCard onSignUp={onSaveProgress} /> : null}
        {supportOn && onOpenSupport && showsSupportRow(support.status) ? (
          <SupportCard onPress={onOpenSupport} testPayment={testPayment} />
        ) : null}
        <StatTiles totals={totals} />
        <MyCoursesCard courses={courses} />
        <SceneCard style={styles.list}>
          {onOpenLamps && support.collected.length > 0 ? (
            <ListItem
              title={t('support.myLamps')}
              value={lampStyle(lamp).name[lang]}
              onPress={onOpenLamps}
            />
          ) : null}
          <ListItem
            title={t('me.goal')}
            value={t('me.goalShort', { count: goal })}
            onPress={() => setOpen('goal')}
          />
          <ListItem
            title={t('me.reminders')}
            value={remindersOn ? formatTime(reminders.time, lang) : t('me.remindersOff')}
            onPress={() => setOpen('reminders')}
          />
          <ListItem
            title={t('me.language')}
            value={LANGUAGE_INFO[lang].nativeName}
            onPress={() => setOpen('language')}
          />
          <ListItem title={t('me.allSettings')} onPress={onOpenSettings} />
        </SceneCard>
      </Screen>
      <GoalSheet visible={open === 'goal'} onClose={close} />
      <ReminderSheet visible={open === 'reminders'} onClose={close} />
      <LanguageSheet visible={open === 'language'} onClose={close} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  title: { flex: 1 },
  list: { paddingVertical: spacing.xs, gap: 0 },
});
