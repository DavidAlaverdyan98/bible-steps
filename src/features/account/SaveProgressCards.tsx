import { useTranslation } from 'react-i18next';

import { useAccount } from '@/state/account';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import { signUpNotNow, useCanSaveProgress, useSignUpReminder } from './signUpGate';

/* D104: learning without an account. Gentle cards, never a block and never guilt. */

/** The words every "save your progress" card shares: why, and what happens without an account. */
function SaveProgressWords() {
  const { t } = useTranslation();
  return (
    <>
      <Text variant="heading" accessibilityRole="header">
        {t('saveProgress.title')}
      </Text>
      <Text>{t('saveProgress.body')}</Text>
      <Text color="textMuted">{t('account.localOnly')}</Text>
    </>
  );
}

/** Home: the reminder, at most once a week, with "Not now". */
export function SignUpReminderCard({ onSignUp }: { onSignUp: () => void }) {
  const { t } = useTranslation();
  if (!useSignUpReminder()) return null;
  return (
    <Card>
      <SaveProgressWords />
      <Button label={t('saveProgress.action')} onPress={onSignUp} fullWidth />
      <Button label={t('account.notNow')} variant="ghost" onPress={signUpNotNow} fullWidth />
    </Card>
  );
}

/**
 * D106: Home for a guest: one quiet line that progress is only on this phone. Hidden while the
 * weekly card shows, which says it already.
 */
export function GuestLine() {
  const { t } = useTranslation();
  const guest = useCanSaveProgress();
  const reminder = useSignUpReminder();
  if (!guest || reminder) return null;
  return (
    <Text variant="caption" color="textMuted" align="center">
      {t('start.guestLine')}
    </Text>
  );
}

/** Home, after signing in to an existing account: one friendly line before old lessons are sent. */
export function SavedLessonsNote({ onOk }: { onOk: () => void }) {
  const { t } = useTranslation();
  const shown = useAccount((s) => s.savedLessonsNote && s.consent === 'none');
  if (!shown) return null;
  return (
    <Card>
      <Text variant="heading" accessibilityRole="header">
        {t('savedLessons.title')}
      </Text>
      <Text>{t('savedLessons.body')}</Text>
      <Button label={t('savedLessons.ok')} onPress={onOk} fullWidth />
    </Card>
  );
}

/** Me without an account: "Save your progress", always there (no reminder timing). */
export function SaveProgressCard({ onSignUp }: { onSignUp: () => void }) {
  const { t } = useTranslation();
  return (
    <Card>
      <SaveProgressWords />
      <Button label={t('saveProgress.action')} onPress={onSignUp} fullWidth />
    </Card>
  );
}
