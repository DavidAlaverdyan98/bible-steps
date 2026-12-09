import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type HostInstance } from 'react-native';

import { env } from '@/config/env';
import type { Lang } from '@/domain/types.ts';
import { today } from '@/lib/clock';
import { log } from '@/lib/log';
import { useProgress } from '@/state/progress';
import { useContentLanguage } from '@/state/selectors';
import { useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { ListItem } from '@/ui/ListItem';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { GoalOptions } from '../onboarding/GoalOptions';
import { LanguageOptions } from '../onboarding/LanguageOptions';

type Open = 'language' | 'goal' | 'reset' | 'resetSure' | null;

/** S10, Step 1 part: language, goal, feedback, About and (not in store builds) Reset progress. */
export function MeScreen({
  devTools,
  onOpenAccount,
}: {
  devTools?: ReactNode;
  /** Signed in: Me → Account (S13). */
  onOpenAccount?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const goal = useSettings((s) => s.dailyGoal);
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const cancelRef = useRef<HostInstance>(null);
  const canReset = env.contentChannel !== 'production';
  const version = Constants.expoConfig?.version ?? '?';

  const chooseLanguage = (language: Lang) => {
    useSettings.getState().setUiLanguage(language);
    close();
  };
  const sendFeedback = (url: string) => {
    WebBrowser.openBrowserAsync(url).catch(() => log.warn('The feedback form could not be opened'));
  };

  return (
    <>
      <Screen scroll>
        <Text variant="title">{t('me.title')}</Text>
        <View>
          {onOpenAccount ? <ListItem title={t('me.account')} onPress={onOpenAccount} /> : null}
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
          {env.feedbackUrl ? (
            <ListItem
              title={t('me.feedback')}
              onPress={() => sendFeedback(env.feedbackUrl ?? '')}
            />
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

      <Sheet visible={open === 'language'} onRequestClose={close}>
        <Text variant="heading">{t('me.language')}</Text>
        <LanguageOptions current={lang} onChoose={chooseLanguage} />
      </Sheet>
      <Sheet visible={open === 'goal'} onRequestClose={close}>
        <Text variant="heading">{t('me.goal')}</Text>
        <GoalOptions
          value={goal}
          onChange={(minutes) => {
            useSettings.getState().setDailyGoal(minutes, today());
            close();
          }}
        />
      </Sheet>
      {/* Two confirmations before anything is deleted. */}
      <Sheet visible={open === 'reset'} onRequestClose={close} focusRef={cancelRef}>
        <Text variant="heading">{t('me.resetTitle')}</Text>
        <Text>{t('me.resetBody')}</Text>
        <Button
          label={t('me.resetConfirm')}
          variant="danger"
          onPress={() => setOpen('resetSure')}
          fullWidth
        />
        <Button
          ref={cancelRef}
          label={t('common.cancel')}
          variant="secondary"
          onPress={close}
          fullWidth
        />
      </Sheet>
      <Sheet visible={open === 'resetSure'} onRequestClose={close} focusRef={cancelRef}>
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
          ref={cancelRef}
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
