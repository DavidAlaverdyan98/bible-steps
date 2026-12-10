import { useCallback, useEffect, useState } from 'react';

import { appSyncSources } from '@/data/syncSources';
import { notificationPermission, type NotificationPermission } from '@/lib/notifications';

/** The notification permission, checked again when the app comes back from the phone's settings. */
export function useNotificationPermission(): {
  permission: NotificationPermission | null;
  refresh: () => void;
} {
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  const refresh = useCallback(() => {
    notificationPermission().then(setPermission, () => setPermission(null));
  }, []);
  useEffect(() => {
    refresh();
    return appSyncSources.onForeground(refresh);
  }, [refresh]);
  return { permission, refresh };
}
