import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { env, previewToolsShown } from '@/config/env';
import { accountDeps, syncAccount } from '@/features/account/appAccount';
import { AllLevelsSwitch } from '@/features/dev/allLevels';
import { DevProgressPanel } from '@/features/dev/DevProgressPanel';
import { SpeedPanel } from '@/features/dev/SpeedPanel';
import { SettingsScreen } from '@/features/me/SettingsScreen';
import { appPushDeps } from '@/features/push/appPush';
import { setChallengePush } from '@/features/push/pushFlow';
import { useAccount } from '@/state/account';
import { Button } from '@/ui/Button';

// D70: the speed readout also shows in --no-dev runs and preview builds; never in a store build.
// D102: not in production or store-test builds.
const showSpeed = previewToolsShown(env);

/** Me → Settings (D87): everything Me used to list, plus the development tools. */
export default function SettingsRoute() {
  const { t } = useTranslation();
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const muted = useAccount((s) => s.challengePushMuted);
  const deps = signedIn ? accountDeps() : null;
  const push = signedIn ? appPushDeps() : null;
  return (
    <SettingsScreen
      onBack={() => router.back()}
      username={signedIn ? username : undefined}
      onOpenProfile={signedIn ? () => router.push('/profile/edit') : undefined}
      onOpenAccount={signedIn ? () => router.push('/account') : undefined}
      onOpenBlocked={signedIn ? () => router.push('/settings/blocked') : undefined}
      onOpenLesson={(lessonId) =>
        router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } })
      }
      onSyncNow={deps ? () => syncAccount(deps) : undefined}
      challengePush={push ? { muted, onChange: (on) => setChallengePush(push, on) } : undefined}
      devTools={
        __DEV__ || showSpeed ? (
          <>
            {__DEV__ ? (
              <>
                <Button
                  label={t('home.devGallery')}
                  variant="secondary"
                  onPress={() => router.push('/dev/components')}
                />
                <Button
                  label={t('home.devLampStyles')}
                  variant="secondary"
                  onPress={() => router.push('/dev/lamps')}
                />
                <AllLevelsSwitch />
                <DevProgressPanel />
              </>
            ) : null}
            {showSpeed ? <SpeedPanel /> : null}
          </>
        ) : undefined
      }
    />
  );
}
