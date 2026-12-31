import { router } from 'expo-router';

import { emailAuthApi } from '@/features/account/appAccount';
import { ChangePasswordScreen } from '@/features/account/ChangePasswordScreen';
import { changePassword } from '@/features/account/emailFlow';
import { err } from '@/lib/result';

/** D105: Settings → Account → Change password (accounts made with email). */
export default function ChangePasswordRoute() {
  const api = emailAuthApi();
  return (
    <ChangePasswordScreen
      change={(current, next) =>
        api ? changePassword(api, current, next) : Promise.resolve(err({ kind: 'server' as const }))
      }
      onDone={() => router.back()}
    />
  );
}
